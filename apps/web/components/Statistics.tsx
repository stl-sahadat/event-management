import { useTranslations } from "next-intl";

export default function Statistics() {
  const t = useTranslations("Home.stats");
  const stats = [
    { label: t("events"), value: "১০০+" },
    { label: t("participants"), value: "১০,০০০+" },
    { label: t("trainers"), value: "৫০+" },
  ];
  return (
    <section className="bg-white py-12">
      <div className="container mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-8">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="text-center p-6 border border-border rounded-xl shadow-card bg-surface-warm"
          >
            <div className="text-4xl font-bold text-primary">{stat.value}</div>
            <div className="text-lg mt-2 text-foreground-muted">
              {stat.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
