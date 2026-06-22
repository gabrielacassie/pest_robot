from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import os
from ultralytics import YOLO
from PIL import Image
import io, time, uvicorn
from fastapi.middleware.trustedhost import TrustedHostMiddleware

app = FastAPI()

# Read allowed origins and hosts from environment for production safety.
allowed_origins_env = os.environ.get("ALLOWED_ORIGINS", "*")
if allowed_origins_env.strip() == "*" or allowed_origins_env.strip() == "":
    allowed_origins = ["*"]
else:
    allowed_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

allowed_hosts_env = os.environ.get("ALLOWED_HOSTS", "*")
if allowed_hosts_env.strip() == "*" or allowed_hosts_env.strip() == "":
    allowed_hosts = ["*"]
else:
    allowed_hosts = [h.strip() for h in allowed_hosts_env.split(",") if h.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=allowed_hosts,
)

model = YOLO("best.pt")
print("Model classes:", model.names)

CLASS_CONFIG = {
    "aphid": {
        "key": "aphid", "name": "Aphid", "scientific": "Myzus persicae",
        "severity": "HIGH", "severityPercent": 85,
        "about": "Aphids are small, soft-bodied insects that cluster on the undersides of leaves and on growing tips. They extract plant sap causing leaf curling, stunted growth, and yellowing. Populations can double every 2–4 days in warm conditions.",
        "reference": "Zheng, Y. et al. (2025). Aphid-YOLO: A lightweight detection model. IEEE Transactions on AgriFood Electronics, 3(2), 605–614.",
        "treatments": [
            {"type": "Bio", "title": "Insecticidal Soap Spray", "description": "Mix 5ml of liquid soap per 1 litre of clean water. Spray directly onto affected leaves, focusing on the undersides where aphids cluster.", "schedule": "Apply every 3 days", "badge": "🌿 Bio", "badgeType": "green"},
            {"type": "Chemical", "title": "Imidacloprid (Confidor 200 SL)", "description": "Apply at 0.5ml per 1 litre of water as a foliar spray. Do not apply within 7 days of harvest. Always wear gloves, mask and goggles.", "schedule": "Apply every 7–10 days", "badge": "⚗ Chemical ⚠", "badgeType": "amber"},
            {"type": "Organic", "title": "Natural Predator Release", "description": "Release ladybugs (Coccinella septempunctata) at ~10 per square metre. They feed on aphid colonies with no chemical residue.", "schedule": "Release once, monitor weekly", "badge": "🍃 Organic", "badgeType": "teal"},
        ],
    },
    "spider_mite": {
        "key": "spider_mite", "name": "Spider Mite", "scientific": "Tetranychus urticae",
        "severity": "MODERATE", "severityPercent": 65,
        "about": "Spider mites pierce leaf cells on the underside of leaves causing bronze stippling, premature senescence, and severe defoliation in dry conditions. Fine webbing is a key identifier.",
        "reference": "Li, Y. et al. (2025). YOLO-DCPG: A lightweight architecture for intensive small-target agricultural pest detection. Frontiers in Plant Science.",
        "treatments": [
            {"type": "Bio", "title": "Strong Water Jet Spray", "description": "Use a sprayer on full-pressure jet setting to dislodge mites from leaf undersides. Repeat daily for one week to disrupt the reproductive cycle.", "schedule": "Apply daily for 7 days", "badge": "🌿 Bio", "badgeType": "green"},
            {"type": "Chemical", "title": "Abamectin Miticide", "description": "Apply at 1ml per 1 litre of water. Targets mite eggs and adults. Do not apply in direct sun or above 35°C.", "schedule": "Apply every 7 days", "badge": "⚗ Chemical ⚠", "badgeType": "amber"},
            {"type": "Organic", "title": "Predatory Mites (Phytoseiulus persimilis)", "description": "Release 5 predatory mites per infested plant. Highly specific predator that feeds exclusively on spider mites.", "schedule": "Release once, monitor 2 weeks", "badge": "🍃 Organic", "badgeType": "teal"},
        ],
    },
    "whitefly": {
        "key": "whitefly", "name": "Whitefly", "scientific": "Bemisia tabaci",
        "severity": "MODERATE", "severityPercent": 60,
        "about": "Whiteflies feed on phloem sap causing chlorosis, leaf drop, and honeydew accumulation that leads to sooty mold. They are the primary vector of Tomato Yellow Leaf Curl Virus (TYLCV).",
        "reference": "Shehu, H.A. et al. (2025). YOLO for early detection and management of tomato pests in Sub-Saharan Africa. Scientific African.",
        "treatments": [
            {"type": "Bio", "title": "Neem Oil Spray", "description": "Mix 2ml neem oil with 1 litre of water and a drop of dish soap. Spray thoroughly over all leaf surfaces including undersides.", "schedule": "Apply every 5 days", "badge": "🌿 Bio", "badgeType": "green"},
            {"type": "Chemical", "title": "Thiamethoxam (Actara 25 WG)", "description": "Apply 0.3g per 1 litre of water as a foliar spray. Systemic insecticide effective on nymphs and adults. Wear full protective equipment.", "schedule": "Apply every 10–14 days", "badge": "⚗ Chemical ⚠", "badgeType": "amber"},
            {"type": "Organic", "title": "Yellow Sticky Traps", "description": "Place yellow sticky traps at canopy height, one trap per 5 m². Whiteflies are strongly attracted to yellow.", "schedule": "Install, replace weekly", "badge": "🍃 Organic", "badgeType": "teal"},
        ],
    },
    "worm": {
        "key": "worm", "name": "Armyworm / Caterpillar", "scientific": "Spodoptera frugiperda",
        "severity": "HIGH", "severityPercent": 80,
        "about": "Armyworms and caterpillars are voracious leaf feeders that can defoliate entire plants within days. They chew large irregular holes in leaves and fruits, and their frass (droppings) can cause secondary fungal infections.",
        "reference": "Kogo, B.K. et al. (2021). Deep learning-based urban tree species mapping using very high-resolution aerial imagery. Remote Sensing, 13(3), 563.",
        "treatments": [
            {"type": "Bio", "title": "Bacillus thuringiensis (Bt) Spray", "description": "Apply Bt-based biopesticide at 2g per 1 litre of water. Targets caterpillar larvae specifically without harming beneficial insects.", "schedule": "Apply every 5–7 days", "badge": "🌿 Bio", "badgeType": "green"},
            {"type": "Chemical", "title": "Chlorpyrifos (Dursban 480 EC)", "description": "Apply at 1.5ml per 1 litre of water. Broad-spectrum insecticide. Avoid application 14 days before harvest. Wear full PPE.", "schedule": "Apply every 10 days", "badge": "⚗ Chemical ⚠", "badgeType": "amber"},
            {"type": "Organic", "title": "Hand Picking & Destroy", "description": "Inspect plants at dawn or dusk when caterpillars are active. Hand-pick and drop into soapy water. Effective for small infestations.", "schedule": "Check daily, remove immediately", "badge": "🍃 Organic", "badgeType": "teal"},
        ],
    },
    "fruit_fly": {
        "key": "fruit_fly", "name": "Fruit Fly", "scientific": "Bactrocera dorsalis",
        "severity": "HIGH", "severityPercent": 90,
        "about": "Fruit flies lay eggs inside ripening fruits. Larvae feed inside causing premature fruit drop, rotting, and total fruit loss. Bactrocera dorsalis is one of the most economically damaging fruit pests in Sub-Saharan Africa.",
        "reference": "Rwomushana, I. et al. (2008). Fruit flies of economic importance in Africa. CABI Publishing.",
        "treatments": [
            {"type": "Bio", "title": "Protein Bait Spray", "description": "Mix hydrolysed protein bait with Malathion and apply as small spots on foliage. Attracts and kills adult fruit flies before egg-laying.", "schedule": "Apply every 7 days", "badge": "🌿 Bio", "badgeType": "green"},
            {"type": "Chemical", "title": "Dimethoate (Rogor 40 EC)", "description": "Apply at 1ml per 1 litre of water as a cover spray. Systemic action kills adults and reduces egg laying. Do not apply within 10 days of harvest.", "schedule": "Apply every 10–14 days", "badge": "⚗ Chemical ⚠", "badgeType": "amber"},
            {"type": "Organic", "title": "Methyl Eugenol Traps", "description": "Deploy male annihilation traps baited with methyl eugenol + insecticide at 1 trap per 100 m². Highly effective at reducing adult male populations.", "schedule": "Install traps, replace monthly", "badge": "🍃 Organic", "badgeType": "teal"},
        ],
    },
}

# Aliases — maps any model output name to a CLASS_CONFIG key
ALIASES = {
    # Class 0
    "beet_armyworm": "worm",
    # Class 1
    "cotton_bollworm": "worm",
    # Class 2
    "green_peach_aphid": "aphid",
    # Class 3
    "oriental-fruit-fly": "fruit_fly",
    "oriental_fruit_fly": "fruit_fly",
    # Class 4
    "silverleaf_whitefly": "whitefly",
    "silverleaf whitefly": "whitefly",
    # Class 5
    "tobacco_cutworm": "worm",
    # Class 6
    "melon_fly": "fruit_fly",
    "melon fly": "fruit_fly",
    # Class 7
    "melon_thrips": "whitefly",  # closest match — or add a separate thrips config
    "melon thrips": "whitefly",
    # Class 8
    "spider_mite": "spider_mite",
    "spider mite": "spider_mite",
}
def resolve_key(raw: str) -> str:
    key = raw.lower().replace(" ", "_").replace("-", "_")
    if key in CLASS_CONFIG:
        return key
    if key in ALIASES:
        return ALIASES[key]
    for known in CLASS_CONFIG:
        if known in key or key in known:
            return known
    for alias in ALIASES:
        if alias in key or key in alias:
            return ALIASES[alias]
    return key

@app.post("/detect")
async def detect(image: UploadFile = File(...)):
    start = time.time()
    img_bytes = await image.read()
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")

    results = model(img, conf=0.6)[0]  # raise from 0.25 to 0.6 
    latency = int((time.time() - start) * 1000)

    if not results.boxes or len(results.boxes) == 0:
        return {
            "result": "healthy",
            "pest_name": None,
            "pest_scientific": None,
            "confidence": None,
            "severity": None,
            "severity_percent": None,
            "bounding_boxes": [],
            "treatments": [],
            "reference": None,
            "about": None,
            "latency_ms": latency,
            "model": "best.pt"
        }

    top = results.boxes[0]
    cls_id = int(top.cls[0])
    raw_key = model.names[cls_id]
    pest_key = resolve_key(raw_key)
    confidence = round(float(top.conf[0]) * 100, 1)

    cfg = CLASS_CONFIG.get(pest_key)

    boxes = []
    for box in results.boxes:
        xywhn = box.xywhn[0].tolist()
        boxes.append({"x": xywhn[0], "y": xywhn[1], "width": xywhn[2], "height": xywhn[3]})

    return {
        "result": "pest",
        "pest_key": pest_key,
        "pest_name": cfg["name"] if cfg else raw_key,
        "pest_scientific": cfg["scientific"] if cfg else None,
        "confidence": confidence,
        "severity": cfg["severity"] if cfg else "MODERATE",
        "severity_percent": cfg["severityPercent"] if cfg else 50,
        "bounding_boxes": boxes,
        "treatments": cfg["treatments"] if cfg else [],
        "reference": cfg["reference"] if cfg else None,
        "about": cfg["about"] if cfg else None,
        "latency_ms": latency,
        "model": "best.pt"
    }

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)