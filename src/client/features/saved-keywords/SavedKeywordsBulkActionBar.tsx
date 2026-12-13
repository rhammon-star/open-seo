import { Copy, FileDown, Layers, Sheet, Tags, Trash2 } from "lucide-react";
import {
  TableBulkActionBar,
  TableBulkActionButton,
  TableBulkExportMenu,
} from "@/client/components/table/TableBulkActionBar";

export function SavedKeywordsBulkActionBar({
  selectedCount,
  onCopy,
  onOpenTags,
  onPlanSelection,
  onExportCsv,
  onExportSheets,
  onDelete,
  onClear,
  exportingSelection,
}: {
  selectedCount: number;
  onCopy: () => void;
  onOpenTags: () => void;
  onPlanSelection?: () => void;
  onExportCsv: () => void;
  onExportSheets: () => void;
  onDelete: () => void;
  onClear: () => void;
  exportingSelection: boolean;
}) {
  if (selectedCount === 0) return null;

  return (
    <TableBulkActionBar
      selectedCount={selectedCount}
      onClear={onClear}
      actions={
        <>
          <div className="flex items-center gap-0.5 px-1.5">
            <TableBulkActionButton
              icon={<Tags className="size-3.5" />}
              onClick={onOpenTags}
            >
              Tags
            </TableBulkActionButton>

            {onPlanSelection ? (
              <TableBulkActionButton
                icon={<Layers className="size-3.5" />}
                onClick={onPlanSelection}
              >
                Planejar página
              </TableBulkActionButton>
            ) : null}

            <TableBulkExportMenu
              busy={exportingSelection}
              actions={[
                {
                  label: "Copiar palavras-chave",
                  icon: <Copy className="size-4" />,
                  onClick: onCopy,
                },
                {
                  label: "Exportar para Planilhas",
                  icon: <Sheet className="size-4" />,
                  onClick: onExportSheets,
                },
                {
                  label: "Exportar CSV",
                  icon: <FileDown className="size-4" />,
                  onClick: onExportCsv,
                },
              ]}
            />
          </div>

          <div className="flex items-center border-l border-border px-1.5">
            <TableBulkActionButton
              icon={<Trash2 className="size-3.5" />}
              onClick={onDelete}
              variant="danger"
            >
              Excluir
            </TableBulkActionButton>
          </div>
        </>
      }
    />
  );
}
