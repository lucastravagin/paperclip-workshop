interface BrandHeaderProps {
  clientName?: string;
}

export function BrandHeader({ clientName }: BrandHeaderProps) {
  return (
    <header className="bg-card border-b border-border px-6 py-4">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo-a360.png" alt="Accelera 360" className="w-8 h-8" />
          <div>
            <h1 className="text-lg font-bold text-foreground">Accelera 360</h1>
            <p className="text-xs text-muted-foreground">Business Accelerator</p>
          </div>
        </div>
        {clientName && (
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Entregáveis para</p>
            <p className="text-base font-semibold text-foreground">{clientName}</p>
          </div>
        )}
      </div>
    </header>
  );
}
