import styles from "./Comments.module.css";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import CommentIcon from "@mui/icons-material/Comment";
import { useState } from "react";
import { authEmitter } from "../../../services/authEmitter";

interface CommentProps {
  id: string;
  author: string;
  authorAvatar: string;
  time: string;
  content: string;
  upvotes: number;
  userVoteValue: number;
  repliesCount: number;
  postId: string;
  depth?: number;
  children?: React.ReactNode;
  onReplyAdded?: (newComment: any) => void;
}

export default function Comment({
  id,
  author,
  authorAvatar,
  time,
  content,
  upvotes,
  userVoteValue,
  repliesCount,
  postId,
  depth = 0,
  children,
  onReplyAdded,
}: CommentProps) {
  const [currentVote, setCurrentVote] = useState(userVoteValue);
  const [currentUpvotes, setCurrentUpvotes] = useState(upvotes);
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);

  const isLoggedIn = authEmitter.isAuthenticated();

  const handleVote = async (value: number) => {
    if (!isLoggedIn) return;
    const token = authEmitter.getToken();
    const newValue = currentVote === value ? 0 : value;

    const diff = newValue - currentVote;
    setCurrentVote(newValue);
    setCurrentUpvotes((prev) => prev + diff);

    try {
      await fetch(`http://localhost:5000/api/posts/comments/${id}/vote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ value: newValue }),
      });
    } catch (err) {
      setCurrentVote(currentVote);
      setCurrentUpvotes(upvotes);
      console.error(err);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || isSending) return;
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
          body: JSON.stringify({ comment: replyText, parentId: id }),
        },
      );

      if (res.ok) {
        const result = await res.json();
        const user = authEmitter.getUser();
        const newReply = {
          id: result.data.id,
          parent_id: id,
          comment: replyText,
          created_at: result.data.created_at,
          author_name: user?.username || "Ty",
          author_avatar: user?.avatar || "/img/pepe_placeholder.png",
          upvotes_count: 0,
          replies_count: 0,
          user_vote_value: 0,
        };
        onReplyAdded?.(newReply);
        setReplyText("");
        setIsReplying(false);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSending(false);
    }
  };

  const canNest = depth < 4;

  return (
    <div className={styles.commentWrapper}>
      <div className={styles.commentHeader}>
        <div className={styles.commentAuthorInfo}>
          <img
            className={styles.commentAvatar}
            src={authorAvatar || "/img/pepe_placeholder.png"}
            alt="avatar"
          />
          <span className={styles.commentAuthor}>{author}</span>
          <span className={styles.commentTime}>{time}</span>
        </div>
      </div>

      <div className={styles.commentContentBox}>
        <p className={styles.commentContentText}>{content}</p>
      </div>

      <div className={styles.commentReactions}>
        <div className={styles.votes}>
          <button
            className={styles.vote}
            onClick={() => handleVote(1)}
            style={{
              color: currentVote === 1 ? "var(--color-secondary)" : undefined,
            }}
          >
            <ArrowUpwardIcon className={styles.icons} />
          </button>
          <span className={styles.text}>{currentUpvotes}</span>
          <button
            className={styles.vote}
            onClick={() => handleVote(-1)}
            style={{ color: currentVote === -1 ? "#ff4444" : undefined }}
          >
            <ArrowDownwardIcon className={styles.icons} />
          </button>
        </div>

        {isLoggedIn && (
          <button
            className={styles.button}
            onClick={() => setIsReplying((prev) => !prev)}
          >
            {repliesCount > 0 && repliesCount}{" "}
            <CommentIcon className={styles.icons} />
            {isReplying ? " Anuluj" : ""}
          </button>
        )}
      </div>

      {isReplying && (
        <div className={styles.addComment} style={{ marginTop: "10px" }}>
          <textarea
            className={styles.commentInput}
            placeholder="Napisz odpowiedź..."
            rows={2}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.ctrlKey) handleSendReply();
            }}
          />
          <button
            className={styles.submitButton}
            onClick={handleSendReply}
            disabled={isSending || !replyText.trim()}
          >
            {isSending ? "..." : "Wyślij"}
          </button>
        </div>
      )}

      {children && canNest && (
        <div className={styles.nestedReplies}>{children}</div>
      )}
      {children && !canNest && (
        <div className={styles.nestedReplies} style={{ borderLeft: "none" }}>
          {children}
        </div>
      )}
    </div>
  );
}
