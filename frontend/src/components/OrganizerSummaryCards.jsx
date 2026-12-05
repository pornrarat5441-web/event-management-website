export default function OrganizerSummaryCards({ cards }) {
  return (
    <section
      aria-label="สรุปสถิติ"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <article
          key={card.label}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <p className="text-sm text-slate-500">{card.label}</p>
          <p className={`mt-2 text-3xl font-bold ${card.color}`}>
            {card.value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
        </article>
      ))}
    </section>
  );
}
