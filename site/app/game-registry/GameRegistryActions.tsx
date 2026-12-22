"use client";

import { useState } from "react";

type Props = {
  candidateId: string;
  repository: string | null;
  action: "APPROVE" | "RETURN";
};

export function GameRegistryAction({ candidateId, repository, action }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit() {
    const note = action === "RETURN" ? window.prompt("请写明需要修复的问题：", "")?.trim() ?? "" : "已人工查看 H5 和验收报告，确认放行。";
    if (action === "RETURN" && !note) return;
    if (action === "APPROVE" && !window.confirm("请确认你已经实际打开 H5、查看验收报告，并允许进入打包上架。")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/game-registry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "human-review",
          candidate_id: candidateId,
          decision: action,
          repository,
          note,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "人工检查操作失败");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "人工检查操作失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="registry-review-action">
      <button type="button" onClick={submit} disabled={busy}>
        {busy ? "处理中" : action === "APPROVE" ? "人工放行" : "退回修复"}
      </button>
      {message ? <small role="status">{message}</small> : null}
    </span>
  );
}
