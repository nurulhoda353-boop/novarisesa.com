"""Starting categories and sites for the Worker Complaint Portal.

Seeded idempotently by app.bootstrap (inserts only what is missing, never overwrites what an admin edited).
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ComplaintCategory, ComplaintSite

# key, icon, default priority, response hours, resolve hours, sensitive, {en, bn, hi, ur, ar}
CATEGORIES: list[tuple[str, str, str, int, int, bool, dict[str, str]]] = [
    ("salary", "wallet", "high", 24, 120, False, {
        "en": "Salary & payments", "bn": "বেতন ও পাওনা", "hi": "वेतन और भुगतान",
        "ur": "تنخواہ اور ادائیگی", "ar": "الراتب والمدفوعات"}),
    ("food", "utensils", "medium", 24, 72, False, {
        "en": "Food & meals", "bn": "খাবার", "hi": "खाना", "ur": "کھانا", "ar": "الطعام"}),
    ("accommodation", "bed", "medium", 24, 96, False, {
        "en": "Accommodation & camp", "bn": "থাকার জায়গা ও ক্যাম্প", "hi": "रहने की जगह और कैंप",
        "ur": "رہائش اور کیمپ", "ar": "السكن والمعسكر"}),
    ("transport", "bus", "medium", 24, 96, False, {
        "en": "Transport", "bn": "যাতায়াত ও পরিবহন", "hi": "परिवहन",
        "ur": "ٹرانسپورٹ", "ar": "المواصلات"}),
    ("coordinator_conduct", "user-x", "high", 24, 120, False, {
        "en": "Coordinator / supervisor behaviour", "bn": "কোঅর্ডিনেটর বা সুপারভাইজারের আচরণ",
        "hi": "कोऑर्डिनेटर या सुपरवाइज़र का व्यवहार", "ur": "کوآرڈینیٹر یا سپروائزر کا رویہ",
        "ar": "سلوك المنسق أو المشرف"}),
    ("negligence", "alert", "medium", 24, 120, False, {
        "en": "Neglect of duty", "bn": "দায়িত্বে অবহেলা", "hi": "कर्तव्य में लापरवाही",
        "ur": "ڈیوٹی میں غفلت", "ar": "الإهمال في أداء الواجب"}),
    ("safety", "hard-hat", "high", 4, 48, False, {
        "en": "Safety & working conditions", "bn": "নিরাপত্তা ও কাজের পরিবেশ",
        "hi": "सुरक्षा और काम का माहौल", "ur": "حفاظت اور کام کا ماحول", "ar": "السلامة وبيئة العمل"}),
    ("harassment", "shield", "high", 4, 72, True, {
        "en": "Harassment, abuse or threats", "bn": "হয়রানি, দুর্ব্যবহার বা হুমকি",
        "hi": "उत्पीड़न, दुर्व्यवहार या धमकी", "ur": "ہراسانی، بدسلوکی یا دھمکی",
        "ar": "التحرش أو الإساءة أو التهديد"}),
    ("discrimination", "scale", "high", 8, 96, True, {
        "en": "Discrimination", "bn": "বৈষম্য", "hi": "भेदभाव", "ur": "امتیازی سلوک", "ar": "التمييز"}),
    ("medical", "heart-pulse", "high", 8, 72, False, {
        "en": "Medical care & insurance", "bn": "চিকিৎসা ও বিমা", "hi": "इलाज और बीमा",
        "ur": "علاج اور انشورنس", "ar": "الرعاية الطبية والتأمين"}),
    ("documents", "file-text", "medium", 24, 168, False, {
        "en": "Iqama, passport & documents", "bn": "ইকামা, পাসপোর্ট ও কাগজপত্র",
        "hi": "इकामा, पासपोर्ट और दस्तावेज़", "ur": "اقامہ، پاسپورٹ اور دستاویزات",
        "ar": "الإقامة والجواز والمستندات"}),
    ("working_hours", "clock", "medium", 24, 120, False, {
        "en": "Working hours, overtime & leave", "bn": "কাজের সময়, ওভারটাইম ও ছুটি",
        "hi": "काम के घंटे, ओवरटाइम और छुट्टी", "ur": "کام کے اوقات، اوور ٹائم اور چھٹی",
        "ar": "ساعات العمل والوقت الإضافي والإجازات"}),
    ("tools", "wrench", "medium", 24, 96, False, {
        "en": "Tools, PPE & equipment", "bn": "যন্ত্রপাতি ও সুরক্ষা সরঞ্জাম",
        "hi": "औज़ार और सुरक्षा उपकरण", "ur": "اوزار اور حفاظتی سامان", "ar": "الأدوات ومعدات الوقاية"}),
    ("corruption", "ban", "high", 8, 120, True, {
        "en": "Bribery or misconduct", "bn": "ঘুষ বা অনিয়ম", "hi": "रिश्वत या गड़बड़ी",
        "ur": "رشوت یا بے ضابطگی", "ar": "رشوة أو سوء سلوك"}),
    ("other", "message", "low", 48, 240, False, {
        "en": "Something else", "bn": "অন্যান্য", "hi": "अन्य", "ur": "دیگر", "ar": "أخرى"}),
]

# name, code, region
SITES: list[tuple[str, str, str]] = [
    ("Madina Aramco Project", "madina", "Madinah Region"),
    ("Qassim-1 Project", "qassim-1", "Qassim Region"),
    ("Head Office", "head-office", ""),
]


def ensure_complaint_seed(db: Session) -> None:
    have = {key for (key,) in db.execute(select(ComplaintCategory.key))}
    for order, (key, icon, priority, response, resolve, sensitive, labels) in enumerate(CATEGORIES):
        if key in have:
            continue
        db.add(
            ComplaintCategory(
                key=key,
                labels=labels,
                icon=icon,
                default_priority=priority,
                response_hours=response,
                resolve_hours=resolve,
                is_sensitive=sensitive,
                sort_order=order,
            )
        )
    known_sites = {code for (code,) in db.execute(select(ComplaintSite.code))}
    for order, (name, code, region) in enumerate(SITES):
        if code in known_sites:
            continue
        db.add(ComplaintSite(name=name, code=code, region=region, coordinators=[], sort_order=order))
