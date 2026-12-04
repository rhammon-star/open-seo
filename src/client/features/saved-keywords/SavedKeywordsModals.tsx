import { AlertCircle } from "lucide-react";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { Alert, AlertDescription } from "@/client/components/ui/alert";

export function RemoveSavedKeywordsError({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function DeleteSavedKeywordsModal({
  selectedCount,
  isPending,
  onClose,
  onConfirm,
}: {
  selectedCount: number;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const keywordWord = selectedCount === 1 ? "palavra-chave" : "palavras-chave";
  const savedWord =
    selectedCount === 1 ? "palavra-chave salva" : "palavras-chave salvas";
  return (
    <ConfirmDialog
      title="Excluir palavras-chave?"
      confirmLabel={`Excluir ${selectedCount} ${keywordWord}`}
      destructive
      pending={isPending}
      onClose={onClose}
      onConfirm={onConfirm}
    >
      Isso excluirá permanentemente {selectedCount} {savedWord}.
    </ConfirmDialog>
  );
}
