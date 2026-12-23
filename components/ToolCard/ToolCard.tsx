import Link from "next/link";
import {
  DocumentTextIcon,
  CalculatorIcon,
  ChartBarIcon,
  ClockIcon,
  QrcodeIcon,
  MenuAlt2Icon,
  CodeIcon,
  LinkIcon,
  PhotographIcon,
  PencilIcon,
  ScissorsIcon,
  GiftIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
} from "@heroicons/react/outline";
import { useTranslation } from "@/hooks/useTranslation";
import { trackToolClick } from "@/lib/gtag";
import { TOOL_CATEGORY_LABELS } from "@/lib/tools-config";
import type { ToolCardProps, ToolIcon } from "@/types";

const iconMap: Record<ToolIcon, typeof DocumentTextIcon> = {
  document: DocumentTextIcon,
  calculator: CalculatorIcon,
  chart: ChartBarIcon,
  clock: ClockIcon,
  qrcode: QrcodeIcon,
  text: MenuAlt2Icon,
  code: CodeIcon,
  link: LinkIcon,
  photograph: PhotographIcon,
  pencil: PencilIcon,
  scissors: ScissorsIcon,
  gift: GiftIcon,
};

export default function ToolCard({
  nameKey,
  descriptionKey,
  href,
  icon,
  category,
  available = true,
  external = false,
}: ToolCardProps) {
  const { t } = useTranslation();
  const Icon = iconMap[icon];
  const toolName = t(nameKey);

  const handleClick = () => {
    if (available) {
      trackToolClick(toolName);
    }
  };

  const cardContent = (
    <div
      className={`group bg-zinc-50 dark:bg-darkOffset rounded-xl p-4 sm:p-5 border border-zinc-200 dark:border-dark-border transition-[border-color,box-shadow] min-h-[112px] h-full flex flex-col justify-between ${
        available
          ? "hover:border-violet-500 hover:shadow-md cursor-pointer"
          : "opacity-60"
      }`}
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="p-2.5 sm:p-3 bg-violet-100 dark:bg-violet-900/30 rounded-lg flex-shrink-0 group-hover:bg-violet-200 dark:group-hover:bg-violet-900/50 transition-colors">
          <Icon
            className="w-5 h-5 sm:w-6 sm:h-6 text-violet-600 dark:text-violet-400"
            aria-hidden="true"
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h3 className="font-semibold text-gray-900 dark:text-zinc-100 text-sm sm:text-base group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                {toolName}
              </h3>
              {!available && (
                <span className="text-xs px-2 py-0.5 bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400 rounded-full">
                  {t("tools.comingSoon")}
                </span>
              )}
            </div>
            {available &&
              (external ? (
                <ExternalLinkIcon
                  className="w-4 h-4 text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors flex-shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <ArrowRightIcon
                  className="w-4 h-4 text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:translate-x-0.5 transition-[color,transform] flex-shrink-0"
                  aria-hidden="true"
                />
              ))}
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
            {t(descriptionKey)}
          </p>
          {category && (
            <span className="inline-block mt-2.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
              {TOOL_CATEGORY_LABELS[category]}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (!available) {
    return cardContent;
  }

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        onClick={handleClick}
      >
        {cardContent}
      </a>
    );
  }

  return (
    <Link
      href={href}
      className="block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      onClick={handleClick}
    >
      {cardContent}
    </Link>
  );
}
