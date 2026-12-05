import { DEFAULT_TEMPLATES } from "@/config";
import { DEFAULT_FIELD_ORDER, DEFAULT_FIELD_ORDER_EN } from "@/config/constants";
import { blankResumeState, blankResumeStateEn } from "@/config/initialResumeData";
import {
  DEFAULT_CONFIG,
  type BasicFieldType,
  type CustomItem,
  type Education,
  type Experience,
  type MenuSection,
  type Project,
  type Publication,
  type ResumeData,
} from "@/types/resume";
import { generateUUID } from "@/utils/uuid";

export type ResumeJsonImportErrorCode =
  | "invalidJson"
  | "unrecognizedResume"
  | "emptyResume";

export class ResumeJsonImportError extends Error {
  readonly code: ResumeJsonImportErrorCode;

  constructor(code: ResumeJsonImportErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ResumeJsonImportError";
    this.code = code;
  }
}

export interface ParseResumeJsonOptions {
  locale?: string;
  preserveId?: boolean;
  fallbackId?: string;
}

const APPLE_REFERENCE_UNIX_OFFSET_SECONDS = 978307200;

const CHARACTERISTIC_WEB_KEYS = [
  "education",
  "experience",
  "projects",
  "menuSections",
  "skillContent",
  "selfEvaluationContent",
  "customData",
  "globalSettings",
  "publications",
] as const;

const CHARACTERISTIC_IOS_KEYS = [
  "name",
  "email",
  "phoneNumber",
  "works",
  "educations",
  "projects",
  "skillSum",
  "introduceSelf",
  "wantJobTitle",
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asTrimmedString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const isInforDetailWrapper = (value: unknown): value is Record<string, unknown> =>
  isRecord(value) && ("id" in value || "value" in value) && typeof value.id === "string";

const readInforValue = (obj: Record<string, unknown>, key: string): unknown => {
  const entry = obj[key];
  if (isRecord(entry) && "value" in entry) {
    return entry.value;
  }
  return undefined;
};

const formatDateToMonth = (date: Date): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const formatDateToFull = (date: Date): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Converts Swift `JSONEncoder` default Date values (seconds since 2001-01-01),
 * Unix timestamps, or date strings into `YYYY-MM` or `YYYY-MM-DD`.
 */
export const parseIOSDate = (value: unknown, mode: "month" | "full" = "month"): string => {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Swift JSONEncoder encodes Date as seconds since 2001-01-01 (~0..1.5e9 for 2001..2048).
    // Unix ms would be > 1e11; Unix seconds around 2020s are ~1.7e9 while Swift seconds are ~7e8.
    let ms: number;
    if (Math.abs(value) >= 1e11) {
      ms = value;
    } else if (value >= -978307200 && value < 1_300_000_000) {
      ms = (value + APPLE_REFERENCE_UNIX_OFFSET_SECONDS) * 1000;
    } else {
      ms = value * 1000;
    }
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) {
      return mode === "full" ? formatDateToFull(date) : formatDateToMonth(date);
    }
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (/^\d{4}-\d{2}(-\d{2})?$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return mode === "full" ? formatDateToFull(parsed) : formatDateToMonth(parsed);
    }
    return trimmed;
  }
  return "";
};

const parseIOSTimeRange = (raw: unknown): string => {
  if (!isRecord(raw)) return "";
  const from = parseIOSDate(raw.from, "month");
  const to = parseIOSDate(raw.to, "month");
  if (from && to) return `${from} - ${to}`;
  if (from) return `${from} - Present`;
  if (to) return to;
  return "";
};

const escapeHtmlText = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const unwrapCandidateObject = (parsed: Record<string, unknown>): Record<string, unknown>[] => {
  const candidates: Record<string, unknown>[] = [parsed];
  if (isRecord(parsed.resume)) candidates.push(parsed.resume);
  if (isRecord(parsed.data)) candidates.push(parsed.data);
  return candidates;
};

const isWebResumeCandidate = (obj: Record<string, unknown>): boolean => {
  if (!isRecord(obj.basic)) return false;
  if ("id" in obj.basic && "value" in obj.basic) return false;
  return CHARACTERISTIC_WEB_KEYS.some((key) => key in obj && obj[key] !== undefined);
};

const isIOSNativeCandidate = (obj: Record<string, unknown>): boolean =>
  CHARACTERISTIC_IOS_KEYS.some((key) => isInforDetailWrapper(obj[key]));

const hasNonEmptyWebContent = (resume: ResumeData): boolean => {
  const b = resume.basic;
  const hasBasic = Boolean(
    b.name.trim() ||
      b.title.trim() ||
      b.email.trim() ||
      b.phone.trim() ||
      b.location.trim() ||
      b.birthDate.trim() ||
      b.employementStatus.trim() ||
      b.customFields.length > 0
  );
  const hasCustom = Object.values(resume.customData).some((items) => items.length > 0);
  return (
    hasBasic ||
    resume.education.length > 0 ||
    resume.experience.length > 0 ||
    resume.projects.length > 0 ||
    (resume.publications?.length ?? 0) > 0 ||
    resume.certificates.length > 0 ||
    Boolean(resume.skillContent.trim()) ||
    Boolean(resume.selfEvaluationContent.trim()) ||
    hasCustom
  );
};

const normalizeFieldOrder = (
  incoming: unknown,
  defaultOrder: BasicFieldType[]
): BasicFieldType[] => {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return defaultOrder.map((field) => ({ ...field }));
  }
  const normalized = incoming
    .filter(isRecord)
    .map((item, idx) => ({
      id: asTrimmedString(item.id) || String(idx + 1),
      key: (asTrimmedString(item.key) || "name") as BasicFieldType["key"],
      label: typeof item.label === "string" ? item.label : asTrimmedString(item.key),
      type: (asTrimmedString(item.type) || "text") as BasicFieldType["type"],
      visible: item.visible !== false,
      ...(typeof item.custom === "boolean" ? { custom: item.custom } : {}),
    }))
    .filter((item) => Boolean(item.key));

  return normalized.length > 0
    ? normalized
    : defaultOrder.map((field) => ({ ...field }));
};

const normalizeWebCandidate = (
  candidate: Record<string, unknown>,
  options: ParseResumeJsonOptions
): ResumeData => {
  const isEn = options.locale === "en";
  const baseDefaults = isEn ? blankResumeStateEn : blankResumeState;
  const defaultFieldOrder = isEn ? DEFAULT_FIELD_ORDER_EN : DEFAULT_FIELD_ORDER;
  const now = new Date().toISOString();

  const rawBasic = isRecord(candidate.basic) ? candidate.basic : {};
  const rawPhotoConfig = isRecord(rawBasic.photoConfig) ? rawBasic.photoConfig : {};
  const rawIcons = isRecord(rawBasic.icons) ? rawBasic.icons : {};

  const basic: ResumeData["basic"] = {
    ...baseDefaults.basic,
    birthDate: typeof rawBasic.birthDate === "string" ? rawBasic.birthDate : "",
    name: typeof rawBasic.name === "string" ? rawBasic.name : "",
    title: typeof rawBasic.title === "string" ? rawBasic.title : "",
    email: typeof rawBasic.email === "string" ? rawBasic.email : "",
    ...(typeof rawBasic.emailUnderline === "boolean"
      ? { emailUnderline: rawBasic.emailUnderline }
      : {}),
    phone: typeof rawBasic.phone === "string" ? rawBasic.phone : "",
    location: typeof rawBasic.location === "string" ? rawBasic.location : "",
    employementStatus:
      typeof rawBasic.employementStatus === "string" ? rawBasic.employementStatus : "",
    photo: typeof rawBasic.photo === "string" ? rawBasic.photo : "",
    icons: {
      ...baseDefaults.basic.icons,
      ...(Object.fromEntries(
        Object.entries(rawIcons).filter(([, v]) => typeof v === "string")
      ) as Record<string, string>),
    },
    photoConfig: {
      ...DEFAULT_CONFIG,
      ...(rawPhotoConfig as Partial<ResumeData["basic"]["photoConfig"]>),
    },
    fieldOrder: normalizeFieldOrder(rawBasic.fieldOrder, defaultFieldOrder),
    customFields: Array.isArray(rawBasic.customFields)
      ? rawBasic.customFields.filter(isRecord).map((field, index) => ({
          id: asTrimmedString(field.id) || `custom-${index + 1}`,
          label: typeof field.label === "string" ? field.label : "",
          value: typeof field.value === "string" ? field.value : "",
          icon: typeof field.icon === "string" ? field.icon : "Globe",
          visible: field.visible !== false,
          custom: field.custom !== false,
          displayLabel:
            typeof field.displayLabel === "boolean" ? field.displayLabel : true,
        }))
      : [],
    githubKey: typeof rawBasic.githubKey === "string" ? rawBasic.githubKey : "",
    githubUseName:
      typeof rawBasic.githubUseName === "string" ? rawBasic.githubUseName : "",
    githubContributionsVisible: Boolean(rawBasic.githubContributionsVisible),
    ...(rawBasic.layout === "left" ||
    rawBasic.layout === "center" ||
    rawBasic.layout === "right"
      ? { layout: rawBasic.layout }
      : {}),
  };

  const education: Education[] = Array.isArray(candidate.education)
    ? candidate.education.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        school: typeof item.school === "string" ? item.school : "",
        major: typeof item.major === "string" ? item.major : "",
        degree: typeof item.degree === "string" ? item.degree : "",
        startDate: typeof item.startDate === "string" ? item.startDate : "",
        endDate: typeof item.endDate === "string" ? item.endDate : "",
        ...(typeof item.gpa === "string" ? { gpa: item.gpa } : {}),
        ...(typeof item.description === "string" ? { description: item.description } : {}),
        visible: item.visible !== false,
        ...(typeof item.logo === "string" ? { logo: item.logo } : {}),
      }))
    : [];

  const experience: Experience[] = Array.isArray(candidate.experience)
    ? candidate.experience.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        company: typeof item.company === "string" ? item.company : "",
        position: typeof item.position === "string" ? item.position : "",
        date: typeof item.date === "string" ? item.date : "",
        details: typeof item.details === "string" ? item.details : "",
        visible: item.visible !== false,
        ...(typeof item.logo === "string" ? { logo: item.logo } : {}),
      }))
    : [];

  const projects: Project[] = Array.isArray(candidate.projects)
    ? candidate.projects.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        name: typeof item.name === "string" ? item.name : "",
        role: typeof item.role === "string" ? item.role : "",
        date: typeof item.date === "string" ? item.date : "",
        description: typeof item.description === "string" ? item.description : "",
        visible: item.visible !== false,
        ...(typeof item.link === "string" ? { link: item.link } : {}),
        ...(typeof item.linkLabel === "string" ? { linkLabel: item.linkLabel } : {}),
      }))
    : [];

  const publications: Publication[] = Array.isArray(candidate.publications)
    ? candidate.publications.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        title: typeof item.title === "string" ? item.title : "",
        authors: typeof item.authors === "string" ? item.authors : "",
        highlightedAuthor:
          typeof item.highlightedAuthor === "string" ? item.highlightedAuthor : "",
        venue: typeof item.venue === "string" ? item.venue : "",
        date: typeof item.date === "string" ? item.date : "",
        status: (typeof item.status === "string" ? item.status : "") as Publication["status"],
        link: typeof item.link === "string" ? item.link : "",
        description: typeof item.description === "string" ? item.description : "",
        visible: item.visible !== false,
      }))
    : [];

  const customData: Record<string, CustomItem[]> = {};
  if (isRecord(candidate.customData)) {
    for (const [key, list] of Object.entries(candidate.customData)) {
      if (!Array.isArray(list)) continue;
      customData[key] = list.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        title: typeof item.title === "string" ? item.title : "",
        subtitle: typeof item.subtitle === "string" ? item.subtitle : "",
        dateRange: typeof item.dateRange === "string" ? item.dateRange : "",
        description: typeof item.description === "string" ? item.description : "",
        visible: item.visible !== false,
      }));
    }
  }

  const menuSections: MenuSection[] =
    Array.isArray(candidate.menuSections) && candidate.menuSections.length > 0
      ? candidate.menuSections.filter(isRecord).map((section, idx) => ({
          id: asTrimmedString(section.id) || `section-${idx}`,
          title: typeof section.title === "string" ? section.title : asTrimmedString(section.id),
          icon: typeof section.icon === "string" ? section.icon : "📄",
          enabled: section.enabled !== false,
          order: typeof section.order === "number" ? section.order : idx,
        }))
      : baseDefaults.menuSections.map((section) => ({ ...section }));

  const resolvedId = options.preserveId
    ? asTrimmedString(candidate.id) || options.fallbackId || generateUUID()
    : generateUUID();

  const rawGlobal = isRecord(candidate.globalSettings) ? candidate.globalSettings : {};
  const templateId =
    typeof candidate.templateId === "string" && candidate.templateId.trim()
      ? candidate.templateId.trim()
      : DEFAULT_TEMPLATES[0]?.id ?? "classic";

  const normalized: ResumeData = {
    id: resolvedId,
    title:
      asTrimmedString(candidate.title) ||
      [basic.name, basic.title].filter(Boolean).join(" - ") ||
      baseDefaults.title,
    createdAt:
      options.preserveId && asTrimmedString(candidate.createdAt)
        ? asTrimmedString(candidate.createdAt)
        : now,
    updatedAt:
      options.preserveId && asTrimmedString(candidate.updatedAt)
        ? asTrimmedString(candidate.updatedAt)
        : now,
    templateId,
    basic,
    education,
    experience,
    projects,
    publications,
    certificates: Array.isArray(candidate.certificates)
      ? candidate.certificates.filter(isRecord).map((cert) => ({
          id: asTrimmedString(cert.id) || generateUUID(),
          url: typeof cert.url === "string" ? cert.url : "",
          width: typeof cert.width === "number" ? cert.width : 100,
        }))
      : [],
    customData,
    skillContent:
      typeof candidate.skillContent === "string" ? candidate.skillContent : "",
    selfEvaluationContent:
      typeof candidate.selfEvaluationContent === "string"
        ? candidate.selfEvaluationContent
        : "",
    activeSection:
      asTrimmedString(candidate.activeSection) || "basic",
    draggingProjectId: null,
    menuSections,
    globalSettings: {
      ...baseDefaults.globalSettings,
      ...(rawGlobal as Partial<ResumeData["globalSettings"]>),
    },
    ...(isRecord(candidate.extensions) ? { extensions: candidate.extensions } : {}),
  };

  if (!hasNonEmptyWebContent(normalized)) {
    throw new ResumeJsonImportError("emptyResume");
  }

  return normalized;
};

const convertIOSNativeToWeb = (
  obj: Record<string, unknown>,
  options: ParseResumeJsonOptions
): ResumeData => {
  const isEn = options.locale === "en";
  const baseDefaults = isEn ? blankResumeStateEn : blankResumeState;
  const defaultFieldOrder = isEn ? DEFAULT_FIELD_ORDER_EN : DEFAULT_FIELD_ORDER;
  const now = new Date().toISOString();

  const name = asTrimmedString(readInforValue(obj, "name"));
  const wantJobTitle = asTrimmedString(readInforValue(obj, "wantJobTitle"));
  const email = asTrimmedString(readInforValue(obj, "email"));
  const phone = asTrimmedString(readInforValue(obj, "phoneNumber"));
  const location = asTrimmedString(readInforValue(obj, "location"));
  const birthDate = parseIOSDate(readInforValue(obj, "birthDay"), "full");
  const homePage = asTrimmedString(readInforValue(obj, "homePage"));

  const customFields: ResumeData["basic"]["customFields"] = [];
  if (homePage) {
    customFields.push({
      id: "homepage",
      label: isEn ? "Homepage" : "个人主页",
      value: homePage,
      icon: "Globe",
      visible: true,
      custom: true,
      displayLabel: false,
    });
  }

  const rawEducations = readInforValue(obj, "educations");
  const education: Education[] = Array.isArray(rawEducations)
    ? rawEducations.filter(isRecord).map((item) => {
        const range = isRecord(item.timeRange) ? item.timeRange : {};
        return {
          id: asTrimmedString(item.id) || generateUUID(),
          school: asTrimmedString(item.school),
          major: asTrimmedString(item.majorin),
          degree: asTrimmedString(item.schoolLevel),
          startDate: parseIOSDate(range.from, "month"),
          endDate: parseIOSDate(range.to, "month"),
          description: typeof item.detail === "string" ? item.detail : "",
          visible: true,
        };
      })
    : [];

  const rawWorks = readInforValue(obj, "works");
  const experience: Experience[] = Array.isArray(rawWorks)
    ? rawWorks.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        company: asTrimmedString(item.company),
        position: asTrimmedString(item.workTitle),
        date: parseIOSTimeRange(item.timeRange),
        details: typeof item.detail === "string" ? item.detail : "",
        visible: true,
      }))
    : [];

  const rawProjects = readInforValue(obj, "projects");
  const projects: Project[] = Array.isArray(rawProjects)
    ? rawProjects.filter(isRecord).map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        name: asTrimmedString(item.projectName),
        role: asTrimmedString(item.projectPosition),
        date: parseIOSTimeRange(item.timeRange),
        description: typeof item.detail === "string" ? item.detail : "",
        visible: true,
      }))
    : [];

  const customData: Record<string, CustomItem[]> = {};
  const customSectionMeta = new Map<string, { title: string; icon: string }>();

  const rawInterns = readInforValue(obj, "interns");
  if (Array.isArray(rawInterns) && rawInterns.length > 0) {
    customData["custom-internships"] = rawInterns.filter(isRecord).map((item) => ({
      id: asTrimmedString(item.id) || generateUUID(),
      title: asTrimmedString(item.company),
      subtitle: asTrimmedString(item.internTitle),
      dateRange: parseIOSTimeRange(item.timeRange),
      description: typeof item.detail === "string" ? item.detail : "",
      visible: true,
    }));
    customSectionMeta.set("custom-internships", {
      title: isEn ? "Internships" : "实习经历",
      icon: "💼",
    });
  }

  const rawCampus = readInforValue(obj, "campusExperices");
  if (Array.isArray(rawCampus) && rawCampus.length > 0) {
    customData["custom-campus"] = rawCampus.filter(isRecord).map((item) => ({
      id: asTrimmedString(item.id) || generateUUID(),
      title: asTrimmedString(item.campusExpriceName),
      subtitle: asTrimmedString(item.campusExpricePosition),
      dateRange: parseIOSTimeRange(item.timeRange),
      description: typeof item.detail === "string" ? item.detail : "",
      visible: true,
    }));
    customSectionMeta.set("custom-campus", {
      title: isEn ? "Campus Experience" : "校园经历",
      icon: "🏫",
    });
  }

  const rawAcademic = readInforValue(obj, "academicExperices");
  if (Array.isArray(rawAcademic) && rawAcademic.length > 0) {
    customData["custom-academic"] = rawAcademic.filter(isRecord).map((item) => ({
      id: asTrimmedString(item.id) || generateUUID(),
      title: asTrimmedString(item.academicName),
      subtitle: asTrimmedString(item.academicExpricePosition),
      dateRange: parseIOSTimeRange(item.timeRange),
      description: typeof item.detail === "string" ? item.detail : "",
      visible: true,
    }));
    customSectionMeta.set("custom-academic", {
      title: isEn ? "Academic Experience" : "科研经历",
      icon: "📚",
    });
  }

  const rawRewards = readInforValue(obj, "rewards");
  if (Array.isArray(rawRewards) && rawRewards.length > 0) {
    const rewardItems = rawRewards
      .filter(isRecord)
      .map((item) => ({
        id: asTrimmedString(item.id) || generateUUID(),
        title: asTrimmedString(item.name),
        subtitle: "",
        dateRange: parseIOSDate(item.date, "month"),
        description: "",
        visible: true,
      }))
      .filter((item) => Boolean(item.title));
    if (rewardItems.length > 0) {
      customData["custom-awards"] = rewardItems;
      customSectionMeta.set("custom-awards", {
        title: isEn ? "Awards & Certificates" : "荣誉证书",
        icon: "🏆",
      });
    }
  }

  const hobbyText = asTrimmedString(readInforValue(obj, "hobby"));
  if (hobbyText) {
    customData["custom-hobbies"] = [
      {
        id: generateUUID(),
        title: isEn ? "Hobbies" : "兴趣爱好",
        subtitle: "",
        dateRange: "",
        description: `<p>${escapeHtmlText(hobbyText)}</p>`,
        visible: true,
      },
    ];
    customSectionMeta.set("custom-hobbies", {
      title: isEn ? "Hobbies" : "兴趣爱好",
      icon: "✨",
    });
  }

  const skillContent =
    typeof readInforValue(obj, "skillSum") === "string"
      ? (readInforValue(obj, "skillSum") as string)
      : "";
  const selfEvaluationContent =
    typeof readInforValue(obj, "introduceSelf") === "string"
      ? (readInforValue(obj, "introduceSelf") as string)
      : "";

  const menuSections: MenuSection[] = [];
  const addedSectionIds = new Set<string>();
  const addSection = (id: string, title: string, icon: string, enabled: boolean) => {
    if (addedSectionIds.has(id)) return;
    addedSectionIds.add(id);
    menuSections.push({ id, title, icon, enabled, order: menuSections.length });
  };

  const moduleOrder = Array.isArray(obj.moduleOrder)
    ? obj.moduleOrder.filter((entry): entry is string => typeof entry === "string")
    : [];

  for (const mod of moduleOrder) {
    switch (mod) {
      case "baseInfor":
        addSection("basic", isEn ? "Profile" : "基本信息", "👤", true);
        break;
      case "skillSum":
        addSection("skills", isEn ? "Skills" : "专业技能", "⚡", Boolean(skillContent.trim()));
        break;
      case "workExperice":
        addSection("experience", isEn ? "Experience" : "工作经验", "💼", experience.length > 0);
        break;
      case "projectExperice":
        addSection("projects", isEn ? "Projects" : "项目经历", "🚀", projects.length > 0);
        break;
      case "educationExperice":
        addSection("education", isEn ? "Education" : "教育经历", "🎓", education.length > 0);
        break;
      case "selfIntroduce":
        addSection("selfEvaluation", isEn ? "Summary" : "自我评价", "📝", Boolean(selfEvaluationContent.trim()));
        break;
      case "internExperice":
        if (customSectionMeta.has("custom-internships")) {
          const meta = customSectionMeta.get("custom-internships")!;
          addSection("custom-internships", meta.title, meta.icon, true);
        }
        break;
      case "campusExperice":
        if (customSectionMeta.has("custom-campus")) {
          const meta = customSectionMeta.get("custom-campus")!;
          addSection("custom-campus", meta.title, meta.icon, true);
        }
        break;
      case "academicExperice":
        if (customSectionMeta.has("custom-academic")) {
          const meta = customSectionMeta.get("custom-academic")!;
          addSection("custom-academic", meta.title, meta.icon, true);
        }
        break;
      case "rewardCert":
        if (customSectionMeta.has("custom-awards")) {
          const meta = customSectionMeta.get("custom-awards")!;
          addSection("custom-awards", meta.title, meta.icon, true);
        }
        break;
      case "hobby":
        if (customSectionMeta.has("custom-hobbies")) {
          const meta = customSectionMeta.get("custom-hobbies")!;
          addSection("custom-hobbies", meta.title, meta.icon, true);
        }
        break;
      default:
        break;
    }
  }

  addSection("basic", isEn ? "Profile" : "基本信息", "👤", true);
  addSection("skills", isEn ? "Skills" : "专业技能", "⚡", Boolean(skillContent.trim()));
  addSection("experience", isEn ? "Experience" : "工作经验", "💼", experience.length > 0);
  addSection("projects", isEn ? "Projects" : "项目经历", "🚀", projects.length > 0);
  addSection("education", isEn ? "Education" : "教育经历", "🎓", education.length > 0);
  if (selfEvaluationContent.trim()) {
    addSection("selfEvaluation", isEn ? "Summary" : "自我评价", "📝", true);
  }
  for (const [sectionId, meta] of customSectionMeta.entries()) {
    addSection(sectionId, meta.title, meta.icon, true);
  }

  const iosExtensions: Record<string, unknown> = {};
  const assignExtString = (key: string) => {
    const val = asTrimmedString(readInforValue(obj, key));
    if (val) iosExtensions[key] = val;
  };
  const assignExtNumber = (key: string) => {
    const val = readInforValue(obj, key);
    if (typeof val === "number" && Number.isFinite(val)) iosExtensions[key] = val;
  };
  assignExtString("gender");
  assignExtNumber("height");
  assignExtNumber("weight");
  assignExtString("politicalBackGround");
  assignExtString("maritalStatus");
  assignExtString("wantJobType");
  assignExtString("wantJobSalary");
  assignExtString("wantJobLocation");

  const docTitle =
    [name, wantJobTitle].filter(Boolean).join(" - ") ||
    (isEn ? "iOS Imported Resume" : "iOS 导入简历");

  const converted: ResumeData = {
    id: options.preserveId && options.fallbackId ? options.fallbackId : generateUUID(),
    title: docTitle,
    createdAt: now,
    updatedAt: now,
    templateId: DEFAULT_TEMPLATES[0]?.id ?? "classic",
    basic: {
      ...baseDefaults.basic,
      name,
      title: wantJobTitle,
      email,
      phone,
      location,
      birthDate,
      employementStatus: "",
      photo: "",
      photoConfig: {
        ...DEFAULT_CONFIG,
        visible: false,
      },
      fieldOrder: defaultFieldOrder.map((f) => ({ ...f })),
      customFields,
      githubKey: "",
      githubUseName: "",
      githubContributionsVisible: false,
      layout: "left",
    },
    education,
    experience,
    projects,
    publications: [],
    certificates: [],
    customData,
    skillContent,
    selfEvaluationContent,
    activeSection: "basic",
    draggingProjectId: null,
    menuSections,
    globalSettings: {
      ...baseDefaults.globalSettings,
    },
    ...(Object.keys(iosExtensions).length > 0
      ? { extensions: { ios: iosExtensions } }
      : {}),
  };

  if (!hasNonEmptyWebContent(converted)) {
    throw new ResumeJsonImportError("emptyResume");
  }

  return converted;
};

export function parseAndNormalizeResumeJson(
  raw: string,
  options: ParseResumeJsonOptions = {}
): ResumeData {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ResumeJsonImportError("invalidJson");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new ResumeJsonImportError("invalidJson");
  }

  if (!isRecord(parsed)) {
    throw new ResumeJsonImportError("invalidJson");
  }

  const candidates = unwrapCandidateObject(parsed);

  const webCandidate = candidates.find(isWebResumeCandidate);
  if (webCandidate) {
    return normalizeWebCandidate(webCandidate, options);
  }

  const iosCandidate = candidates.find(isIOSNativeCandidate);
  if (iosCandidate) {
    return convertIOSNativeToWeb(iosCandidate, options);
  }

  throw new ResumeJsonImportError("unrecognizedResume");
}
