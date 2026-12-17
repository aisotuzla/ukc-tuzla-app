export type Status =
  | "na_cekanju" | "pozvan_nije_se_javio" | "vise_puta_pozvan_nije_se_javio"
  | "termin_zakazan" | "potrebno_ponovno_zakazivanje" | "pregled_obavljen" | "arhiviran";

export type Role = "nurse" | "doctor" | "head_nurse" | "clinic_head" | "admin";

export interface Patient {
  id: string; patientNo: string; firstName: string; lastName: string; phone: string;
}
export interface Request {
  id: string; patientId: string; clinic: string; department: string; specialty: string;
  status: Status; referralRequired: boolean; referralIssued: boolean; createdAt: string;
  doctor?: string; note?: string; calls: { date: string; outcome: string; by: string; note?: string }[];
  appointment?: { date: string; time: string; room: string; status: string };
}
export interface StaffUser { name: string; role: Role; department: string; clinic: string; }