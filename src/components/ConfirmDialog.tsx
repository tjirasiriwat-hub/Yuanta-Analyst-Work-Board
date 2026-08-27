"use client";

import { useI18n } from "@/i18n/provider";
import { Button, Modal } from "./ui";

/** Delete confirmation - replaces window.confirm everywhere in the app. */
export function ConfirmDialog({
  open,
  title,
  message,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  message?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      title={title ?? t("delete.title")}
      onClose={onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? t("common.saving") : t("common.confirm")}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600">{message ?? t("delete.message")}</p>
    </Modal>
  );
}
