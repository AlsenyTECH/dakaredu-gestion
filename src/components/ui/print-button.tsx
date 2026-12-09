"use client";

export function PrintButton({ label = "Imprimer" }: { label?: string }) {
  return (
    <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
      {label}
    </button>
  );
}
