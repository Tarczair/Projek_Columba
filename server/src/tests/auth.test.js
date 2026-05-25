const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

process.env.PGUSER = process.env.POSTGRES_USER || "user";
process.env.PGPASSWORD = process.env.POSTGRES_PASSWORD || "password";
process.env.PGDATABASE = process.env.POSTGRES_DB || "projekt_columba";
process.env.PGHOST = "localhost";
process.env.PGPORT = "5432";

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "twoj_bardzo_tajny_klucz_123";
}

if (process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(
    "@db:",
    "@localhost:",
  );
} else {
  process.env.DATABASE_URL = `postgresql://${process.env.PGUSER}:${process.env.PGPASSWORD}@${process.env.PGHOST}:${process.env.PGPORT}/${process.env.PGDATABASE}`;
}

const request = require("supertest");
const express = require("express");
const apiRoutes = require("../routes/api.routes");
const pool = require("../config/db");

const app = express();
app.use(express.json());
app.use("/api", apiRoutes);

const userA = {
  username: "test_user_A",
  email: "test_user_A@example.com",
  password: "BezpieczneHaslo123!",
};
const userB = {
  username: "test_user_B",
  email: "test_user_B@example.com",
  password: "BezpieczneHaslo456!",
};

let tokenA, tokenB, userBId, testCommunityId;
const testCommunityName = `TestComm${Date.now()}`;
let testPostId, testCommentId, friendshipId, conversationId;

beforeAll(async () => {
  await pool.query("DELETE FROM users WHERE email IN ($1, $2)", [
    userA.email,
    userB.email,
  ]);
  await pool.query("DELETE FROM communities WHERE name LIKE 'TestComm%'");
});

afterAll(async () => {
  try {
    if (testPostId)
      await pool.query("DELETE FROM posts WHERE id = $1", [testPostId]);
    if (testCommunityId)
      await pool.query("DELETE FROM communities WHERE id = $1", [
        testCommunityId,
      ]);
    await pool.query("DELETE FROM users WHERE email IN ($1, $2)", [
      userA.email,
      userB.email,
    ]);
  } catch (err) {
    console.error("Cleanup error:", err.message);
  }
  await pool.end();
});

describe("Auth", () => {
  it("rejestruje użytkownika A", async () => {
    const res = await request(app).post("/api/register").send(userA);
    expect(res.status).toBe(201);
    expect(res.body.user).toHaveProperty("email", userA.email);
  });

  it("rejestruje użytkownika B", async () => {
    const res = await request(app).post("/api/register").send(userB);
    expect(res.status).toBe(201);
    userBId = res.body.user.id;
  });

  it("zwraca 500 przy zduplikowanym emailu/loginie", async () => {
    const res = await request(app).post("/api/register").send(userA);
    expect(res.status).toBe(500);
  });

  it("loguje użytkownika A i zapisuje token", async () => {
    const res = await request(app)
      .post("/api/login")
      .send({ identity: userA.email, password: userA.password });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    tokenA = res.body.token;
  });

  it("loguje użytkownika B przez username", async () => {
    const res = await request(app)
      .post("/api/login")
      .send({ identity: userB.username, password: userB.password });
    expect(res.status).toBe(200);
    tokenB = res.body.token;
  });

  it("zwraca 401 przy błędnym haśle", async () => {
    const res = await request(app)
      .post("/api/login")
      .send({ identity: userA.email, password: "ZleHaslo!" });
    expect(res.status).toBe(401);
  });
});

describe("User", () => {
  it("GET /me zwraca dane zalogowanego użytkownika", async () => {
    const res = await request(app)
      .get("/api/me")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("username", userA.username);
  });

  it("GET /me zwraca 401 bez tokena", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
  });

  it("GET /users/:username zwraca profil użytkownika B", async () => {
    const res = await request(app)
      .get(`/api/users/${userB.username}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("friendshipStatus");
  });

  it("PUT /user/update aktualizuje profil", async () => {
    const res = await request(app)
      .put("/api/user/update")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ username: userA.username, bio: "testowe bio" });
    expect(res.status).toBe(200);
    expect(res.body.user).toHaveProperty("bio", "testowe bio");
  });

  it("PUT /user/update zwraca 400 przy zajętym username", async () => {
    const res = await request(app)
      .put("/api/user/update")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ username: userB.username, bio: "bio" });
    expect(res.status).toBe(400);
  });
});

describe("Community", () => {
  it("tworzy społeczność", async () => {
    const res = await request(app)
      .post("/api/createcommunity")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: testCommunityName,
        description: "opis",
        rules: JSON.stringify([]),
        tags: JSON.stringify([]),
      });
    expect(res.status).toBe(201);
    testCommunityId = res.body.communityId;
  });

  it("zwraca 400 przy duplikacie nazwy", async () => {
    const res = await request(app)
      .post("/api/createcommunity")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: testCommunityName,
        description: "opis",
        rules: JSON.stringify([]),
        tags: JSON.stringify([]),
      });
    expect(res.status).toBe(400);
  });

  it("pobiera szczegóły społeczności", async () => {
    const res = await request(app)
      .get(`/api/communities/${testCommunityName}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("name", testCommunityName);
  });

  it("użytkownik B dołącza do społeczności", async () => {
    const res = await request(app)
      .post("/api/joincommunity")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: testCommunityName });
    expect(res.status).toBe(200);
  });

  it("właściciel aktualizuje społeczność", async () => {
    const res = await request(app)
      .put(`/api/communities-by-id/${testCommunityId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: testCommunityName,
        description: "nowy opis",
        rules: JSON.stringify([]),
      });
    expect(res.status).toBe(200);
  });

  it("nieautoryzowany nie może edytować społeczności", async () => {
    const res = await request(app)
      .put(`/api/communities-by-id/${testCommunityId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: testCommunityName, description: "próba" });
    expect(res.status).toBe(403);
  });

  it("użytkownik B opuszcza społeczność", async () => {
    const res = await request(app)
      .post("/api/leavecommunity")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: testCommunityName });
    expect(res.status).toBe(200);
  });
});

describe("Post", () => {
  it("dodaje post", async () => {
    const res = await request(app)
      .post("/api/addpost")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        title: "Test post",
        post: "treść",
        community_name: testCommunityName,
      });
    expect(res.status).toBe(201);
    testPostId = res.body.postId;
  });

  it("zwraca 400 gdy brakuje wymaganych pól", async () => {
    const res = await request(app)
      .post("/api/addpost")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ title: "tytuł" });
    expect(res.status).toBe(400);
  });

  it("zapisuje głos na post", async () => {
    const res = await request(app)
      .post(`/api/posts/${testPostId}/vote`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ value: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("currentVote", 1);
  });

  it("anuluje głos na post", async () => {
    const res = await request(app)
      .post(`/api/posts/${testPostId}/vote`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ value: 0 });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("currentVote", 0);
  });

  it("wysyła zgłoszenie posta", async () => {
    const res = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        post_id: testPostId,
        community_id: testCommunityId,
        description: "spam",
      });
    expect(res.status).toBe(201);
  });
});

describe("Comment", () => {
  it("dodaje komentarz", async () => {
    const res = await request(app)
      .post(`/api/posts/${testPostId}/comments`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ comment: "testowy komentarz" });
    expect(res.status).toBe(201);
    testCommentId = res.body.data.id;
  });

  it("pobiera komentarze posta", async () => {
    const res = await request(app).get(`/api/posts/${testPostId}/comments`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it("głosuje na komentarz", async () => {
    const res = await request(app)
      .post(`/api/posts/comments/${testCommentId}/vote`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ value: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("currentVote", 1);
  });
});

describe("Friend", () => {
  it("A wysyła zaproszenie do B", async () => {
    const res = await request(app)
      .post(`/api/users/${userB.username}/friend`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("friendshipStatus", "request_sent");
  });

  it("B widzi zaproszenie i je akceptuje", async () => {
    const invites = await request(app)
      .get("/api/friends/invites")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(invites.status).toBe(200);
    friendshipId = invites.body[0].friendship_id;

    const res = await request(app)
      .post("/api/friends/respond")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ friendshipId, status: "accepted" });
    expect(res.status).toBe(200);
  });

  it("A ma B na liście znajomych", async () => {
    const res = await request(app)
      .get("/api/friends")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe("Message", () => {
  it("otwiera konwersację z użytkownikiem B", async () => {
    const res = await request(app)
      .get(`/api/conversations/friend/${userBId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    conversationId = res.body.conversation_id;
  });

  it("wysyła wiadomość", async () => {
    const res = await request(app)
      .post("/api/messages")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ conversationId, content: "hej!" });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("content", "hej!");
  });

  it("zwraca 400 bez conversationId", async () => {
    const res = await request(app)
      .post("/api/messages")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ content: "hej!" });
    expect(res.status).toBe(400);
  });
});

describe("Delete", () => {
  it("nieuprawniony nie może usunąć posta", async () => {
    const res = await request(app)
      .delete(`/api/posts/${testPostId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(res.status).toBe(403);
  });

  it("autor usuwa własny post", async () => {
    const res = await request(app)
      .delete(`/api/posts/${testPostId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    testPostId = null;
  });

  it("nieuprawniony nie może usunąć społeczności", async () => {
    const res = await request(app)
      .delete(`/api/communities/${testCommunityName}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(res.status).toBe(403);
  });

  it("właściciel usuwa społeczność", async () => {
    const res = await request(app)
      .delete(`/api/communities/${testCommunityName}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    testCommunityId = null;
  });
});
