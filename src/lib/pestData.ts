export type Severity = "HIGH" | "MODERATE" | "LOW";
export type TreatmentType = "Bio" | "Chemical" | "Organic";

export interface Treatment {
  type: TreatmentType;
  title: string;
  description: string;
  schedule: string;
  badge: string;
  badgeType: "green" | "amber" | "teal";
}

export interface PestConfig {
  key: string;
  name: string;
  scientific: string;
  severity: Severity;
  severityPercent: number;
  about: string;
  treatments: Treatment[];
  reference: string;
}

export const CLASS_CONFIG: Record<string, PestConfig> = {
  aphid: {
    key: "aphid",
    name: "Aphid",
    scientific: "Myzus persicae",
    severity: "HIGH",
    severityPercent: 85,
    about:
      "Aphids are small, soft-bodied insects that cluster on the undersides of leaves and on growing tips. They extract plant sap causing leaf curling, stunted growth, and yellowing. They also vector Potato Virus Y (PVY) and Cucumber Mosaic Virus (CMV). Populations can double every 2–4 days in warm conditions.",
    treatments: [
      {
        type: "Bio",
        title: "Insecticidal Soap Spray",
        description:
          "Mix 5ml of liquid soap (not detergent) per 1 litre of clean water. Spray directly onto affected leaves, focusing on the undersides where aphids cluster.",
        schedule: "Apply every 3 days",
        badge: "🌿 Bio",
        badgeType: "green",
      },
      {
        type: "Chemical",
        title: "Imidacloprid (Confidor 200 SL)",
        description:
          "Apply at 0.5ml per 1 litre of water as a foliar spray. Do not apply within 7 days of harvest. Always wear gloves, mask and goggles. Rotate with other insecticides.",
        schedule: "Apply every 7–10 days",
        badge: "⚗ Chemical ⚠",
        badgeType: "amber",
      },
      {
        type: "Organic",
        title: "Natural Predator Release",
        description:
          "Release ladybugs (Coccinella septempunctata) or green lacewings at ~10 per square metre. They feed on aphid colonies with no chemical residue.",
        schedule: "Release once, monitor weekly",
        badge: "🍃 Organic",
        badgeType: "teal",
      },
    ],
    reference:
      "Zheng, Y. et al. (2025). Aphid-YOLO: A lightweight detection model for real-time identification of aphids. IEEE Transactions on AgriFood Electronics, 3(2), 605–614.",
  },
  whitefly: {
    key: "whitefly",
    name: "Whitefly",
    scientific: "Bemisia tabaci",
    severity: "MODERATE",
    severityPercent: 60,
    about:
      "Whiteflies feed on phloem sap causing chlorosis, leaf drop, and honeydew accumulation that leads to sooty mold. They are the primary vector of Tomato Yellow Leaf Curl Virus (TYLCV).",
    treatments: [
      {
        type: "Bio",
        title: "Neem Oil Spray",
        description:
          "Mix 2ml neem oil with 1 litre of water and a drop of dish soap. Spray thoroughly over all leaf surfaces including undersides.",
        schedule: "Apply every 5 days",
        badge: "🌿 Bio",
        badgeType: "green",
      },
      {
        type: "Chemical",
        title: "Thiamethoxam (Actara 25 WG)",
        description:
          "Apply 0.3g per 1 litre of water as a foliar spray. Systemic insecticide effective on nymphs and adults. Wear full protective equipment.",
        schedule: "Apply every 10–14 days",
        badge: "⚗ Chemical ⚠",
        badgeType: "amber",
      },
      {
        type: "Organic",
        title: "Yellow Sticky Traps",
        description:
          "Place yellow sticky traps at canopy height, one trap per 5 m². Whiteflies are strongly attracted to yellow.",
        schedule: "Install, replace weekly",
        badge: "🍃 Organic",
        badgeType: "teal",
      },
    ],
    reference:
      "Shehu, H.A. et al. (2025). YOLO for early detection and management of tomato pests in Sub-Saharan Africa. Scientific African.",
  },
  spider_mite: {
    key: "spider_mite",
    name: "Spider Mite",
    scientific: "Tetranychus urticae",
    severity: "MODERATE",
    severityPercent: 65,
    about:
      "Spider mites pierce leaf cells on the underside of leaves causing bronze stippling, premature senescence, and severe defoliation in dry conditions. Fine webbing is a key identifier.",
    treatments: [
      {
        type: "Bio",
        title: "Strong Water Jet Spray",
        description:
          "Use a sprayer on full-pressure jet setting to dislodge mites from leaf undersides. Repeat daily for one week to disrupt the reproductive cycle.",
        schedule: "Apply daily for 7 days",
        badge: "🌿 Bio",
        badgeType: "green",
      },
      {
        type: "Chemical",
        title: "Abamectin Miticide",
        description:
          "Apply at 1ml per 1 litre of water. Targets mite eggs and adults. Do not apply in direct sun or above 35°C.",
        schedule: "Apply every 7 days",
        badge: "⚗ Chemical ⚠",
        badgeType: "amber",
      },
      {
        type: "Organic",
        title: "Predatory Mites (Phytoseiulus persimilis)",
        description:
          "Release 5 predatory mites per infested plant. Highly specific predator that feeds exclusively on spider mites.",
        schedule: "Release once, monitor 2 weeks",
        badge: "🍃 Organic",
        badgeType: "teal",
      },
    ],
    reference:
      "Li, Y. et al. (2025). YOLO-DCPG: A lightweight architecture for intensive small-target agricultural pest detection. Frontiers in Plant Science.",
  },
  leafminer: {
    key: "leafminer",
    name: "Leafminer (Tuta absoluta)",
    scientific: "Tuta absoluta",
    severity: "HIGH",
    severityPercent: 80,
    about:
      "Tuta absoluta is one of the most destructive tomato pests worldwide. Larvae mine inside leaf tissue creating serpentine galleries, also attacking fruits and stems. Crop losses can reach 80–100% without management.",
    treatments: [
      {
        type: "Bio",
        title: "Remove & Destroy Infested Leaves",
        description:
          "Manually remove all leaves with serpentine mines. Seal in plastic and burn — do not compost. Prevents larvae from completing their cycle.",
        schedule: "Remove daily until clear",
        badge: "🌿 Bio",
        badgeType: "green",
      },
      {
        type: "Chemical",
        title: "Spinosad (Tracer 240 SC)",
        description:
          "Apply at 0.4ml per 1 litre of water. Biological insecticide effective against Tuta absoluta larvae. Rotate every 2 applications.",
        schedule: "Apply every 7 days, rotate",
        badge: "⚗ Chemical ⚠",
        badgeType: "amber",
      },
      {
        type: "Organic",
        title: "Tuta absoluta Pheromone Traps",
        description:
          "Deploy sex pheromone traps at 1 per 1000 m² for monitoring (4 per 1000 m² for mass trapping). Replace lure every 4–6 weeks.",
        schedule: "Install traps, replace monthly",
        badge: "🍃 Organic",
        badgeType: "teal",
      },
    ],
    reference:
      "Shehu, H.A. et al. (2025). YOLO for early detection and management of Tuta absoluta-induced tomato leaf diseases. Scientific African.",
  },
};

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectionResult {
  result: "pest" | "healthy";
  pest_key?: string;
  pest_name: string | null;
  pest_scientific?: string | null;
  confidence: number | null;
  severity: Severity | null;
  severity_percent?: number;
  bounding_boxes: BoundingBox[];
  treatments: Treatment[];
  reference: string | null;
  about?: string;
  latency_ms: number;
  model: string;
}

const MOCK_SEQUENCE = ["aphid", "healthy", "whitefly", "healthy", "spider_mite", "healthy", "leafminer", "healthy"];

export function getMockDetection(callIndex: number): DetectionResult {
  const slot = MOCK_SEQUENCE[callIndex % MOCK_SEQUENCE.length];
  if (slot === "healthy") {
    return {
      result: "healthy",
      pest_name: null,
      confidence: null,
      severity: null,
      bounding_boxes: [],
      treatments: [],
      reference: null,
      latency_ms: 38 + Math.floor(Math.random() * 20),
      model: "yolov8-mock",
    };
  }
  const cfg = CLASS_CONFIG[slot];
  const confidence = 78 + Math.floor(Math.random() * 18);
  return {
    result: "pest",
    pest_key: cfg.key,
    pest_name: cfg.name,
    pest_scientific: cfg.scientific,
    confidence,
    severity: cfg.severity,
    severity_percent: cfg.severityPercent,
    bounding_boxes: [
      {
        x: 0.35 + Math.random() * 0.2,
        y: 0.30 + Math.random() * 0.2,
        width: 0.28 + Math.random() * 0.1,
        height: 0.24 + Math.random() * 0.1,
      },
    ],
    treatments: cfg.treatments,
    reference: cfg.reference,
    about: cfg.about,
    latency_ms: 42 + Math.floor(Math.random() * 25),
    model: "yolov8-mock",
  };
}
