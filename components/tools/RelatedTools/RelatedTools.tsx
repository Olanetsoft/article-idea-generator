import Link from "next/link";
import {
  tools,
  getRelatedTools,
  TOOL_CATEGORY_LABELS,
} from "@/lib/tools-config";
import { useTranslation } from "@/hooks/useTranslation";
import {
  PhotographIcon,
  DocumentTextIcon,
  LinkIcon,
  CodeIcon,
  QrcodeIcon,
  PencilIcon,
  ClockIcon,
  CalculatorIcon,
  ChartBarIcon,
  ScissorsIcon,
  MenuAlt2Icon,
  GiftIcon,
  ExternalLinkIcon,
} from "@heroicons/react/outline";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  photograph: PhotographIcon,
  document: DocumentTextIcon,
  link: LinkIcon,
  code: CodeIcon,
  qrcode: QrcodeIcon,
  pencil: PencilIcon,
  clock: ClockIcon,
  calculator: CalculatorIcon,
  chart: ChartBarIcon,
  text: MenuAlt2Icon,
  scissors: ScissorsIcon,
  gift: GiftIcon,
};

interface RelatedToolsProps {
  currentToolId: string;
  maxTools?: number;
  title?: string;
  /** Max-width class so the section aligns with the host page's container */
  containerClassName?: string;
}

export const RelatedTools = ({
  currentToolId,
  maxTools = 3,
  title = "Recommended Next Tools",
  containerClassName = "max-w-6xl",
}: RelatedToolsProps) => {
  const { t } = useTranslation();

  const relatedTools = getRelatedTools(currentToolId, maxTools);
  const totalToolsCount = tools.filter((tool) => tool.available).length;

  return (
    <section className={`w-full ${containerClassName} mt-12 sm:mt-16`}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
          {title}
        </h2>
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors whitespace-nowrap"
        >
          All {totalToolsCount} tools
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M17 8l4 4m0 0l-4 4m4-4H3"
            />
          </svg>
        </Link>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {relatedTools.map((tool) => {
          const Icon = iconMap[tool.icon] || DocumentTextIcon;
          const cardClass =
            "group p-5 bg-white dark:bg-dark-card rounded-xl border border-gray-200 dark:border-dark-border hover:border-violet-500 dark:hover:border-violet-500 hover:shadow-lg transition-[border-color,box-shadow] focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500";
          const inner = (
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 bg-violet-100 dark:bg-violet-900/30 rounded-lg flex items-center justify-center flex-shrink-0 group-hover:bg-violet-200 dark:group-hover:bg-violet-900/50 transition-colors">
                <Icon
                  className="w-5 h-5 text-violet-600 dark:text-violet-400"
                  aria-hidden="true"
                />
              </div>
              <div className="flex-1 min-w-0">
                <span className="inline-block text-[11px] font-medium uppercase tracking-wide text-violet-600 dark:text-violet-400 mb-0.5">
                  {TOOL_CATEGORY_LABELS[tool.category]}
                </span>
                <h3 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-white mb-1 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                  <span className="truncate">{t(tool.nameKey)}</span>
                  {tool.external && (
                    <ExternalLinkIcon
                      className="w-4 h-4 text-gray-400 flex-shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                  {t(tool.descriptionKey)}
                </p>
              </div>
            </div>
          );

          if (tool.external) {
            return (
              <a
                key={tool.id}
                href={tool.href}
                target="_blank"
                rel="noopener noreferrer"
                className={cardClass}
              >
                {inner}
              </a>
            );
          }

          return (
            <Link key={tool.id} href={tool.href} className={cardClass}>
              {inner}
            </Link>
          );
        })}
      </div>
    </section>
  );
};
