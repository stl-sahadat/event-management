export default function EventCard({
  title,
  summary,
  buttonText,
}: {
  title: string;
  summary: string;
  buttonText: string;
}) {
  return (
    <div className="bg-white shadow-card rounded-xl p-6 border border-border">
      <h3 className="text-xl font-bold text-foreground">{title}</h3>
      <p className="mt-2 text-foreground-muted">{summary}</p>
      <button
        className="mt-4 border border-secondary text-secondary hover:bg-gold-surface px-4 py-2 rounded-lg font-bold text-sm focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none transition-colors cursor-pointer"
        aria-label={`${buttonText} for ${title}`}
      >
        {buttonText}
      </button>
    </div>
  );
}
