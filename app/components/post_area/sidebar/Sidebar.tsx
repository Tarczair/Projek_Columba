import styles from "./Sidebar.module.css";
import { useState } from "react";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { Link } from "react-router";
import { authEmitter } from "../../services/authEmitter";

interface Rule {
  rule_title: string;
  description: string;
}

interface SidebarProps {
  name?: string;
  description?: string;
  createdAt?: string;
  rules?: Rule[];
  tags?: string[];
  communities?: any[];
  friends?: any[];
}

export function Sidebar({
  name = "Nazwa społeczności",
  description = "Brak opisu.",
  createdAt,
  rules = [],
  tags = [],
  communities = [],
  friends = [],
}: SidebarProps) {
  const avatarPath = "/img/pepe_placeholder.png";
  const [isRules, setIsRules] = useState(false);
  const toogleRules = () => setIsRules(!isRules);

  const [isCommunities, setIsCommunities] = useState(false);
  const toogleCommunities = () => setIsCommunities(!isCommunities);

  const [isContact, setIsContact] = useState(false);
  const toogleContact = () => setIsContact(!isContact);

  const dateDisplay = createdAt
    ? new Date(createdAt).toLocaleDateString("pl-PL")
    : "Nieznana";

  const currentUser = authEmitter.getUser();
  const currentUserId = currentUser?.id;

  const actualFriends = friends
    .map((f) => {
      return f.user_id_1 === currentUserId
        ? f.users_friendships_user_id_2Tousers
        : f.users_friendships_user_id_1Tousers;
    })
    .filter(Boolean);

  return (
    <div className={styles.sidebar}>
      <div className={styles.newSection}>
        <h2 className={styles.text}>{name}</h2>
        <p className={styles.text}>Utworzona: {dateDisplay}</p>
      </div>

      <div className={styles.newSection}>
        <h3 className={styles.text}>Opis społeczności</h3>
        <p className={styles.text}>{description}</p>
      </div>

      {tags.length > 0 && (
        <div className={styles.newSection}>
          <p className={styles.text}>TAGI:</p>
          <ul className={styles.list}>
            {tags.map((tag, index) => (
              <li key={index}>#{tag}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.newSection}>
        <button className={styles.button} onClick={toogleRules}>
          REGULAMIN{" "}
          {isRules ? (
            <ExpandLessIcon className={styles.icon} />
          ) : (
            <ExpandMoreIcon className={styles.icon} />
          )}
        </button>
        {isRules && (
          <ul className={styles.list}>
            {rules.length > 0 ? (
              rules.map((rule, index) => (
                <li key={index} className={styles.ruleItem}>
                  <strong>{rule.rule_title}</strong>: {rule.description}
                </li>
              ))
            ) : (
              <li className={styles.text}>Brak zdefiniowanych zasad.</li>
            )}
          </ul>
        )}
      </div>

      <div className={styles.newSection}>
        <h3 className={styles.text}>TWOJE SPOŁECZNOŚCI</h3>
        <ul className={styles.list}>
          {communities
            .slice(0, isCommunities ? communities.length : 3)
            .map((community, index) => (
              <li key={index} className={styles.list}>
                <Link to={`/c/${community.name}`} className={styles.link}>
                  <img
                    className={styles.avatar}
                    src={community.avatar || avatarPath}
                    alt="avatar"
                  />{" "}
                  {community.name}
                </Link>
              </li>
            ))}
        </ul>
        <button className={styles.button} onClick={toogleCommunities}>
          {isCommunities ? "Mniej" : "Więcej"} społeczności{" "}
          {isCommunities ? (
            <ExpandLessIcon className={styles.icon} />
          ) : (
            <ExpandMoreIcon className={styles.icon} />
          )}
        </button>
      </div>

      <div className={styles.newSection}>
        <h3 className={styles.text}>TWOJE KONTAKTY</h3>
        <ul className={styles.list}>
          {actualFriends
            .slice(0, isContact ? actualFriends.length : 3)
            .map((friend, index) => (
              <li key={index} className={styles.list}>
                <Link
                  to={`/dm?userId=${friend.id}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    textDecoration: "none",
                    color: "inherit",
                  }}
                >
                  <img
                    className={styles.avatar}
                    src={friend.avatar_url || avatarPath}
                    alt="avatar"
                  />{" "}
                  {friend.username}
                </Link>
              </li>
            ))}
        </ul>
        <button className={styles.button} onClick={toogleContact}>
          {isContact ? "Mniej" : "Więcej"} kontaktów{" "}
          {isContact ? (
            <ExpandLessIcon className={styles.icon} />
          ) : (
            <ExpandMoreIcon className={styles.icon} />
          )}
        </button>
      </div>
    </div>
  );
}
