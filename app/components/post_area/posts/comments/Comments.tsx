import styles from "./Comments.module.css";
import Comment from "./Comment";
import { useState, useEffect, useCallback } from "react";
import { authEmitter } from "../../../services/authEmitter";

interface RawComment {
  id: string;
  parent_id: string | null;
  comment: string;
  created_at: string;
  author_name: string;
  author_avatar: string;
  upvotes_count: number;
  replies_count: number;
  user_vote_value: number;
}

interface CommentNode extends RawComment {
  children: CommentNode[];
}

interface CommentsProps {
  postId: string;
}

// Buduje drzewo komentarzy z płaskiej listy
function buildTree(flat: RawComment[]): CommentNode[] {
  const map = new Map<string, CommentNode>();
  const roots: CommentNode[] = [];

  flat.forEach((c) => map.set(c.id, { ...c, children: [] }));

  flat.forEach((c) => {
    const node = map.get(c.id)!;
    if (c.parent_id && map.has(c.parent_id)) {
      map.get(c.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString("pl-PL", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

interface CommentTreeProps {
  nodes: CommentNode[];
  postId: string;
  depth?: number;
  onReplyAdded: (newComment: RawComment) => void;
}

function CommentTree({
  nodes,
  postId,
  depth = 0,
  onReplyAdded,
}: CommentTreeProps) {
  return (
    <>
      {nodes.map((node) => (
        <Comment
          key={node.id}
          id={node.id}
          postId={postId}
          author={node.author_name}
          authorAvatar={node.author_avatar}
          time={formatDate(node.created_at)}
          content={node.comment}
          upvotes={node.upvotes_count}
          userVoteValue={node.user_vote_value}
          repliesCount={node.replies_count}
          depth={depth}
          onReplyAdded={onReplyAdded}
        >
          {node.children.length > 0 && (
            <CommentTree
              nodes={node.children}
              postId={postId}
              depth={depth + 1}
              onReplyAdded={onReplyAdded}
            />
          )}
        </Comment>
      ))}
    </>
  );
}

export default function Comments({ postId }: CommentsProps) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [flatComments, setFlatComments] = useState<RawComment[]>([]);
  const [tree, setTree] = useState<CommentNode[]>([]);
  const [newComment, setNewComment] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const updateAuth = () => setIsLoggedIn(authEmitter.isAuthenticated());
    updateAuth();
    authEmitter.subscribe("authChange", updateAuth);
    return () => authEmitter.unsubscribe("authChange", updateAuth);
  }, []);

  const fetchComments = useCallback(async () => {
    if (!postId) return;
    setIsLoading(true);
    try {
      const token = authEmitter.getToken();
      const res = await fetch(
        `http://localhost:5000/api/posts/${postId}/comments`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (res.ok) {
        const data = await res.json();
        const flat: RawComment[] = data.data || [];
        setFlatComments(flat);
        setTree(buildTree(flat));
      }
    } catch (err) {
      console.error("Błąd ładowania komentarzy:", err);
    } finally {
      setIsLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  // Dodaje nowy komentarz do lokalnego stanu bez przeładowania
  const handleReplyAdded = useCallback((newReply: RawComment) => {
    setFlatComments((prev) => {
      const updated = [...prev, newReply];
      setTree(buildTree(updated));
      return updated;
    });
  }, []);

  const handleAddTopComment = async () => {
    if (!newComment.trim() || isSending) return;
    const token = authEmitter.getToken();
    setIsSending(true);

    try {
      const res = await fetch(
        `http://localhost:5000/api/posts/${postId}/comments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ comment: newComment }),
        },
      );

      if (res.ok) {
        const result = await res.json();
        const user = authEmitter.getUser();
        const created: RawComment = {
          id: result.data.id,
          parent_id: null,
          comment: newComment,
          created_at: result.data.created_at,
          author_name: user?.username || "Ty",
          author_avatar: user?.avatar || "/img/pepe_placeholder.png",
          upvotes_count: 0,
          replies_count: 0,
          user_vote_value: 0,
        };
        handleReplyAdded(created);
        setNewComment("");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={styles.commentContainer}>
      {isLoggedIn && (
        <div className={styles.addComment}>
          <textarea
            className={styles.commentInput}
            placeholder="Napisz komentarz... (Ctrl+Enter żeby wysłać)"
            rows={2}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.ctrlKey) handleAddTopComment();
            }}
          />
          <button
            className={styles.submitButton}
            onClick={handleAddTopComment}
            disabled={isSending || !newComment.trim()}
          >
            {isSending ? "..." : "Dodaj komentarz"}
          </button>
        </div>
      )}

      <div className={styles.commentsList}>
        {isLoading ? (
          <p
            style={{
              color: "var(--color-text)",
              opacity: 0.5,
              textAlign: "center",
            }}
          >
            Ładowanie komentarzy...
          </p>
        ) : tree.length === 0 ? (
          <p
            style={{
              color: "var(--color-text)",
              opacity: 0.5,
              textAlign: "center",
            }}
          >
            Brak komentarzy. Bądź pierwszy!
          </p>
        ) : (
          <CommentTree
            nodes={tree}
            postId={postId}
            onReplyAdded={handleReplyAdded}
          />
        )}
      </div>
    </div>
  );
}
