import { HugeiconsIcon, type HugeiconsIconProps, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowUp02Icon,
  ArrowUpRight01Icon,
  BookBookmark02Icon,
  Calendar03Icon,
  Cancel01Icon,
  Copy01Icon,
  Database01Icon,
  Download04Icon,
  File02Icon,
  FilterIcon,
  GameController03Icon,
  InformationCircleIcon,
  LibraryIcon,
  Link01Icon,
  LinkSquare02Icon,
  LiveStreaming02Icon,
  Moon02Icon,
  ReloadIcon,
  Search01Icon,
  SparklesIcon,
  StarIcon,
  Sun03Icon,
  TestTube01Icon,
  Tick02Icon,
  Undo02Icon,
  Upload04Icon,
  WorkHistoryIcon,
} from "@hugeicons/core-free-icons";

export type IconProps = Omit<HugeiconsIconProps, "icon">;
export type Icon = ((props: IconProps) => React.JSX.Element) & { displayName?: string };

function icon(svg: IconSvgElement, name: string): Icon {
  const Component: Icon = (props) => <HugeiconsIcon icon={svg} aria-hidden="true" {...props} />;
  Component.displayName = name;
  return Component;
}

export const Activity = icon(Activity01Icon, "Activity");
export const ArrowLeft = icon(ArrowLeft02Icon, "ArrowLeft");
export const ArrowUp = icon(ArrowUp02Icon, "ArrowUp");
export const ArrowUpRight = icon(ArrowUpRight01Icon, "ArrowUpRight");
export const BookMarked = icon(BookBookmark02Icon, "BookMarked");
export const CalendarDays = icon(Calendar03Icon, "CalendarDays");
export const Check = icon(Tick02Icon, "Check");
export const ChevronDown = icon(ArrowDown01Icon, "ChevronDown");
export const Clipboard = icon(Copy01Icon, "Clipboard");
export const Database = icon(Database01Icon, "Database");
export const Download = icon(Download04Icon, "Download");
export const ExternalLink = icon(LinkSquare02Icon, "ExternalLink");
export const FileText = icon(File02Icon, "FileText");
export const Filter = icon(FilterIcon, "Filter");
export const FlaskConical = icon(TestTube01Icon, "FlaskConical");
export const Gamepad2 = icon(GameController03Icon, "Gamepad2");
export const History = icon(WorkHistoryIcon, "History");
export const Info = icon(InformationCircleIcon, "Info");
export const Library = icon(LibraryIcon, "Library");
export const LinkIcon = icon(Link01Icon, "LinkIcon");
export const Moon = icon(Moon02Icon, "Moon");
export const Radio = icon(LiveStreaming02Icon, "Radio");
export const RotateCcw = icon(ReloadIcon, "RotateCcw");
export const Search = icon(Search01Icon, "Search");
export const Sparkles = icon(SparklesIcon, "Sparkles");
export const Star = icon(StarIcon, "Star");
export const Sun = icon(Sun03Icon, "Sun");
export const Undo2 = icon(Undo02Icon, "Undo2");
export const Upload = icon(Upload04Icon, "Upload");
export const X = icon(Cancel01Icon, "X");
