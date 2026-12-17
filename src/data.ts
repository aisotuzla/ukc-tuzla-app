import type { Patient, Request, StaffUser } from "./types";

export const staffUsers: StaffUser[] = [
  { name: "Lejla Karić", role: "nurse", clinic: "Klinika za interne bolesti", department: "Kardiološka ambulanta" },
  { name: "Emir Softić", role: "doctor", clinic: "Klinika za interne bolesti", department: "Kardiološka ambulanta" },
  { name: "Amina Hadžić", role: "head_nurse", clinic: "Sve klinike", department: "Svi odjeli" },
  { name: "Nina Jahić", role: "admin", clinic: "Sve klinike", department: "Administracija" },
  { name: "Adnan Mujkić", role: "doctor", clinic: "Klinika za neurologiju", department: "Opća neurološka ambulanta" },
  { name: "Selma Delić", role: "nurse", clinic: "Klinika za neurologiju", department: "Opća neurološka ambulanta" },
  { name: "Mirza Osmić", role: "doctor", clinic: "Klinika za ortopediju i traumatologiju", department: "Ortopedska ambulanta" }
];

export const initialPatients: Patient[] = [
  { id: "p1", patientNo: "DEMO-0001", firstName: "Amar", lastName: "Hodžić", phone: "060-000-0101" },
  { id: "p2", patientNo: "DEMO-0002", firstName: "Emina", lastName: "Selimović", phone: "060-000-0102" },
  { id: "p3", patientNo: "DEMO-0003", firstName: "Tarik", lastName: "Mehić", phone: "060-000-0103" },
  { id: "p4", patientNo: "DEMO-0004", firstName: "Una", lastName: "Begić", phone: "060-000-0104" },
  { id: "p5", patientNo: "DEMO-0005", firstName: "Haris", lastName: "Džafić", phone: "060-000-0105" }
];

const now = new Date();
const day = (n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return d.toISOString().slice(0,10); };
export const initialRequests: Request[] = [
  { id: "R-1001", patientId: "p1", clinic: "Klinika za interne bolesti", department: "Kardiološka ambulanta", specialty: "Kardiologija", status: "na_cekanju", referralRequired: true, referralIssued: true, createdAt: day(-4), calls: [] },
  { id: "R-1002", patientId: "p2", clinic: "Klinika za neurologiju", department: "Opća neurološka ambulanta", specialty: "Neurologija", status: "pozvan_nije_se_javio", referralRequired: true, referralIssued: true, createdAt: day(-8), calls: [{ date: day(-1), outcome: "Nije se javio", by: "Selma Delić" }] },
  { id: "R-1003", patientId: "p3", clinic: "Klinika za ortopediju i traumatologiju", department: "Ortopedska ambulanta", specialty: "Ortopedija", status: "termin_zakazan", referralRequired: false, referralIssued: false, createdAt: day(-2), doctor: "Mirza Osmić", appointment: { date: day(1), time: "09:20", room: "Ambulanta 8", status: "Zakazan" }, calls: [{ date: day(-1), outcome: "Javio se", by: "Lejla Karić" }] },
  { id: "R-1004", patientId: "p1", clinic: "Klinika za neurologiju", department: "Opća neurološka ambulanta", specialty: "Neurologija", status: "na_cekanju", referralRequired: true, referralIssued: true, createdAt: day(-1), calls: [] },
  { id: "R-1005", patientId: "p4", clinic: "Klinika za interne bolesti", department: "Endokrinološka ambulanta", specialty: "Endokrinologija", status: "pregled_obavljen", referralRequired: true, referralIssued: true, createdAt: day(-12), doctor: "Emir Softić", appointment: { date: day(-2), time: "10:00", room: "Ambulanta 12", status: "Obavljen" }, calls: [] }
];

export const clinics = [
  "Klinika za interne bolesti", "Klinika za hirurgiju", "Klinika za kardiovaskularnu hirurgiju",
  "Klinika za invazivnu kardiologiju", "Klinika za ortopediju i traumatologiju",
  "Klinika za neurohirurgiju", "Klinika za bolesti uha, grla i nosa i hirurgiju glave i vrata",
  "Klinika za plastičnu i maksilofacijalnu hirurgiju", "Klinika za očne bolesti",
  "Klinika za ginekologiju i akušerstvo", "Klinika za anesteziologiju i reanimatologiju",
  "Klinika za dječije bolesti", "Klinika za zarazne bolesti", "Klinika za neurologiju",
  "Klinika za psihijatriju", "Klinika za plućne bolesti", "Klinika za kožne bolesti",
  "Klinika za fizikalnu medicinu i rehabilitaciju", "Klinika za onkologiju i radioterapiju",
  "Klinika za radiologiju i nuklearnu medicinu",
  "Klinika za hematologiju i transplantaciju matičnih ćelija hematopoeze",
  "Klinika za urologiju", "Klinika za torakalnu hirurgiju",
  "Poliklinika za laboratorijsku dijagnostiku", "Poliklinika za transfuziologiju",
  "Zavod za kliničku farmakologiju", "Zavod za psihološku i socijalnu zaštitu",
  "Centar za palijativnu njegu i terapiju bola", "Centar za rijetke bolesti"
];