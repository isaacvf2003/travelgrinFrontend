"use client";

import { Trash2 } from "lucide-react";
import { type ConfirmDeleteModalState } from "./types";

export default function ConfirmDeleteModal({
  modal,
  setModal,
}: {
  modal: ConfirmDeleteModalState;
  setModal: React.Dispatch<React.SetStateAction<ConfirmDeleteModalState>>;
}) {
  if (!modal.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white p-6 text-slate-900 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <Trash2 className="h-7 w-7" />
        </div>
        <div className="mt-4 text-center">
          <h3 className="text-lg font-bold text-slate-900">{modal.title || "Confirmar eliminación"}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {modal.message || "¿Seguro que querés eliminar este ítem? Esta acción no se puede deshacer."}
          </p>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={modal.isLoading}
            onClick={() => setModal((prev) => ({ ...prev, isOpen: false }))}
            className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={modal.isLoading}
            onClick={async () => {
              try {
                setModal((prev) => ({ ...prev, isLoading: true }));
                await modal.onConfirm();
              } catch (error) {
                console.error("Error al eliminar", error);
              } finally {
                setModal({ isOpen: false, title: "", message: "", onConfirm: () => {}, isLoading: false });
              }
            }}
            className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-rose-700 disabled:opacity-50"
          >
            {modal.isLoading ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>
    </div>
  );
}

