import { useMemo, useState } from "react";
import { Activity, Archive, Bell, CalendarDays, Check, ChevronDown, ClipboardList, Clock3, Download, FilePlus2, Filter, HeartPulse, LayoutDashboard, LogOut, Phone, Plus, Search, Settings, ShieldCheck, Stethoscope, Users, X } from "lucide-react";
import { clinics, initialPatients, initialRequests, staffUsers } from "./data";
import type { Patient, Request, Role, Status } from "./types";
import ukcLogo from "./ukc-logo-small.png";

const statusLabels: Record<Status,string> = {
  na_cekanju:"Na čekanju", pozvan_nije_se_javio:"Pozvan – nije se javio",
  vise_puta_pozvan_nije_se_javio:"Više puta pozvan – nije se javio",
  termin_zakazan:"Termin zakazan", potrebno_ponovno_zakazivanje:"Potrebno ponovno zakazivanje",
  pregled_obavljen:"Pregled obavljen", arhiviran:"Arhiviran"
};
const roleLabels: Record<Role,string> = { nurse:"Medicinska sestra", doctor:"Doktor", head_nurse:"Glavna sestra", clinic_head:"Šef klinike", admin:"Administrator" };
const statusClass: Record<Status,string> = {
  na_cekanju:"blue", pozvan_nije_se_javio:"amber", vise_puta_pozvan_nije_se_javio:"orange",
  termin_zakazan:"violet", potrebno_ponovno_zakazivanje:"rose", pregled_obavljen:"green", arhiviran:"gray"
};

export default function App() {
  const [userIndex,setUserIndex] = useState(0);
  const user = staffUsers[userIndex];
  const [patients,setPatients] = useState<Patient[]>(initialPatients);
  const [requests,setRequests] = useState<Request[]>(initialRequests);
  const [page,setPage] = useState("Pregled");
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("svi");
  const [selected,setSelected] = useState<string|null>(null);
  const [modal,setModal] = useState<"patient"|"request"|"appointment"|null>(null);
  const [toast,setToast] = useState("");
  const [form,setForm] = useState({ firstName:"",lastName:"",phone:"",clinic:clinics[0],department:"Ambulanta",specialty:"Opća medicina",referralRequired:"da",referralIssued:"da",patientId:"",requestId:"",doctor:"Emir Softić",date:new Date(Date.now()+86400000).toISOString().slice(0,10),time:"09:00" });

  const visibleRequests = useMemo(() => requests.filter(r => {
    const p = patients.find(x=>x.id===r.patientId);
    const text = `${p?.firstName} ${p?.lastName} ${p?.patientNo} ${p?.phone} ${r.department} ${r.specialty}`.toLowerCase();
    const roleOk = user.role === "nurse"
      ? r.department === user.department
      : user.role === "doctor"
        ? r.doctor === user.name
        : true;
    const clinicOk = user.role !== "clinic_head" || r.clinic === user.clinic;
    const filterOk = filter === "svi" || r.status === filter;
    const pageOk = page === "Arhiva" ? r.status==="arhiviran" : page==="Pregled" ? r.status!=="arhiviran" : true;
    return text.includes(query.toLowerCase()) && roleOk && clinicOk && filterOk && pageOk;
  }),[requests,patients,query,filter,page,user]);

  const selectedRequest = requests.find(r=>r.id===selected);
  const selectedPatient = selectedRequest ? patients.find(p=>p.id===selectedRequest.patientId) : undefined;
  const counts = {
    waiting: requests.filter(r=>["na_cekanju","pozvan_nije_se_javio","vise_puta_pozvan_nije_se_javio","potrebno_ponovno_zakazivanje"].includes(r.status)).length,
    booked: requests.filter(r=>r.status==="termin_zakazan").length,
    done: requests.filter(r=>r.status==="pregled_obavljen").length,
    noanswer: requests.filter(r=>r.status==="pozvan_nije_se_javio"||r.status==="vise_puta_pozvan_nije_se_javio").length
  };
  const notify = (s:string) => { setToast(s); window.setTimeout(()=>setToast(""),2600); };
  const updateRequest = (id:string, patch:Partial<Request>) => setRequests(prev=>prev.map(r=>r.id===id?{...r,...patch}:r));

  function addPatient() {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.phone.trim()) return notify("Unesite ime, prezime i telefon.");
    const id = `p${Date.now()}`;
    const patient = { id, patientNo:`DEMO-${String(patients.length+1).padStart(4,"0")}`, firstName:form.firstName.trim(), lastName:form.lastName.trim(), phone:form.phone.trim() };
    setPatients(prev=>[patient,...prev]); setForm(f=>({...f,patientId:id})); setModal("request"); notify("Simulirani pacijent je upisan.");
  }
  function addRequest() {
    const p = patients.find(x=>x.id===form.patientId);
    if (!p) return notify("Odaberite pacijenta.");
    const r:Request = { id:`R-${Date.now().toString().slice(-6)}`, patientId:p.id, clinic:form.clinic, department:form.department, specialty:form.specialty, status:"na_cekanju", referralRequired:form.referralRequired==="da", referralIssued:form.referralRequired==="da" && form.referralIssued==="da", createdAt:new Date().toISOString().slice(0,10), calls:[] };
    setRequests(prev=>[r,...prev]); setSelected(r.id); setModal(null); setPage("Pregled"); notify("Kontrolni zahtjev je kreiran.");
  }
  function logCall(outcome:string) {
    if (!selectedRequest) return;
    const call = { date:new Date().toLocaleString("bs-BA"), outcome, by:user.name };
    const missed = [...selectedRequest.calls,{...call}].filter(c=>c.outcome==="Nije se javio"||c.outcome==="Broj nije dostupan").length;
    const status:Status = outcome==="Javio se" ? "na_cekanju" : outcome==="Odgodio" ? "potrebno_ponovno_zakazivanje" : missed>=2 ? "vise_puta_pozvan_nije_se_javio" : "pozvan_nije_se_javio";
    updateRequest(selectedRequest.id,{calls:[...selectedRequest.calls,call],status});
    notify(`Poziv evidentiran: ${outcome}.`);
  }
  function book() {
    if (!selectedRequest) return;
    const conflict = requests.some(r=>r.id!==selectedRequest.id && r.doctor===form.doctor && r.appointment?.date===form.date && r.appointment?.time===form.time && r.appointment.status!=="Otkazan");
    if (conflict) return notify("Ovaj termin je već zauzet u demo rasporedu.");
    updateRequest(selectedRequest.id,{doctor:form.doctor,status:"termin_zakazan",appointment:{date:form.date,time:form.time,room:"Ambulanta 12",status:"Zakazan"}});
    setModal(null); notify("Termin je zakazan u simulaciji.");
  }
  function markArrived(r:Request) {
    updateRequest(r.id,{appointment:r.appointment?{...r.appointment,status:"Pacijent stigao"}:undefined});
    notify("Dolazak pacijenta evidentiran.");
  }
  function complete(r:Request) {
    updateRequest(r.id,{status:"pregled_obavljen",appointment:r.appointment?{...r.appointment,status:"Obavljen"}:undefined});
    notify("Pregled je označen kao obavljen.");
  }
  function exportCsv() {
    const rows = [["Broj","Ime","Prezime","Telefon","Klinika","Odjel","Status","Doktor","Datum termina"],...visibleRequests.map(r=>{const p=patients.find(x=>x.id===r.patientId)!;return [p.patientNo,p.firstName,p.lastName,p.phone,r.clinic,r.department,statusLabels[r.status],r.doctor||"",r.appointment?.date||""];})];
    const csv = rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(";")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="ukc-demo-evidencija.csv";a.click();URL.revokeObjectURL(a.href);
  }

  const nav = [
    {label:"Pregled",icon:LayoutDashboard},{label:"Lista pacijenata",icon:ClipboardList},
    {label:"Raspored",icon:CalendarDays},{label:"Arhiva",icon:Archive},
    ...(user.role==="admin"||user.role==="head_nurse"||user.role==="clinic_head"?[{label:"Izvještaji",icon:Activity}]:[]),
    ...(user.role==="admin"?[{label:"Postavke",icon:Settings}]:[])
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><img src={ukcLogo} alt="UKC Logo" className="logo-icon"/></div><div><b>UKC TUZLA</b><small>Kontrolni pregledi</small></div></div>
      <div className="unit-label">GRADINA · DEMO SISTEM</div>
      <div className="nav-caption">RADNI PROSTOR</div>
      {nav.map(n=><button key={n.label} className={`nav-item ${page===n.label?"active":""}`} onClick={()=>{setPage(n.label);setSelected(null);}}><n.icon size={18}/>{n.label}</button>)}
      <div className="sidebar-bottom"><ShieldCheck size={17}/><span>Simulacijski režim<br/><b>Bez stvarnih podataka</b></span></div>
    </aside>
    <main className="main">
      <header className="topbar">
        <div><div className="eyebrow">UNIVERZITETSKI KLINIČKI CENTAR TUZLA</div><h1>{page}</h1></div>
        <div className="top-actions"><span className="demo-pill"><span/> DEMO PODACI</span><button className="icon-button" title="Obavještenja"><Bell size={18}/></button>
          <label className="user-switch"><span className="avatar">{user.name.split(" ").map(x=>x[0]).join("")}</span><select value={userIndex} onChange={e=>{setUserIndex(Number(e.target.value));setSelected(null);}}>{staffUsers.map((s,i)=><option key={s.name} value={i}>{s.name} · {roleLabels[s.role]}</option>)}</select><ChevronDown size={15}/></label>
        </div>
      </header>

      {page==="Pregled" && <section className="content">
        <div className="welcome-row"><div><h2>Dobro došli, {user.name.split(" ")[0]}</h2><p>Pregled aktivnih kontrolnih zahtjeva i današnjih aktivnosti.</p></div><button className="primary" onClick={()=>{setForm(f=>({...f,firstName:"",lastName:"",phone:""}));setModal("patient");}}><Plus size={17}/> Upiši pacijenta</button></div>
        <div className="stats">
          <Stat icon={<Users/>} label="Aktivni zahtjevi" value={counts.waiting} tone="blue" hint="Čekaju poziv ili novi termin"/>
          <Stat icon={<CalendarDays/>} label="Zakazani termini" value={counts.booked} tone="violet" hint="Spremni za pregled"/>
          <Stat icon={<Check/>} label="Obavljeni pregledi" value={counts.done} tone="green" hint="Evidentirani u sistemu"/>
          <Stat icon={<Phone/>} label="Bez odgovora" value={counts.noanswer} tone="amber" hint="Potrebno ponovno pozivanje"/>
        </div>
        <div className="section-heading"><div><h3>Kontrolni zahtjevi</h3><p>Najnoviji predmeti u evidenciji</p></div><button className="quiet" onClick={()=>setPage("Lista pacijenata")}>Prikaži kompletnu listu →</button></div>
        <RequestTable requests={visibleRequests.slice(0,6)} patients={patients} onSelect={setSelected} selected={selected}/>
        <div className="bottom-grid"><div className="panel"><div className="panel-title"><Clock3 size={18}/> Tok rada</div><div className="workflow"><span>1</span><div><b>Na čekanju</b><small>Sestra evidentira zahtjev i poziva pacijenta.</small></div><span>2</span><div><b>Zakazivanje</b><small>Odabir doktora i slobodnog termina.</small></div><span>3</span><div><b>Dolazak</b><small>Sestra označava da je pacijent stigao.</small></div><span>4</span><div><b>Pregled i arhiva</b><small>Doktor zaključuje pregled; historija ostaje sačuvana.</small></div></div></div>
          <div className="panel"><div className="panel-title"><ShieldCheck size={18}/> Pristup i privatnost</div><p className="panel-copy">Ova verzija koristi izmišljene osobe i lokalne demo podatke. Prijava, prava pristupa i sigurnosna pravila moraju biti aktivirani prije produkcijske upotrebe.</p><div className="security-line"><span className="security-dot"/> Demo okruženje aktivno</div></div></div>
      </section>}

      {page==="Lista pacijenata" && <section className="content">
        <div className="welcome-row"><div><h2>Evidencija pacijenata</h2><p>Pretražite osobu ili filtrirajte kontrolne zahtjeve po statusu.</p></div><button className="primary" onClick={()=>setModal("patient")}><Plus size={17}/> Upiši pacijenta</button></div>
        <div className="toolbar"><div className="searchbox"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ime, prezime, broj ili telefon..."/></div><div className="filterbox"><Filter size={17}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="svi">Svi statusi</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div><button className="outline" onClick={exportCsv}><Download size={16}/> Izvoz CSV</button></div>
        <RequestTable requests={visibleRequests} patients={patients} onSelect={setSelected} selected={selected}/>
      </section>}

      {page==="Raspored" && <section className="content">
        <div className="welcome-row"><div><h2>Raspored pregleda</h2><p>Pregled zakazanih termina i statusa dolaska.</p></div></div>
        <div className="panel"><div className="panel-title"><CalendarDays size={18}/> Zakazani termini</div>
          {requests.filter(r=>r.appointment && r.status!=="arhiviran").sort((a,b)=>(a.appointment!.date+a.appointment!.time).localeCompare(b.appointment!.date+b.appointment!.time)).map(r=>{const p=patients.find(x=>x.id===r.patientId)!;return <div className="appointment-row" key={r.id}><div className="date-tile"><b>{r.appointment!.date.slice(8,10)}</b><small>{r.appointment!.date.slice(5,7)}. mj.</small></div><div className="appointment-info"><b>{p.firstName} {p.lastName}</b><small>{r.specialty} · {r.doctor||"Doktor nije dodijeljen"} · {r.appointment!.room}</small></div><b className="time">{r.appointment!.time}</b><span className={`status ${r.appointment!.status==="Obavljen"?"green":r.appointment!.status==="Pacijent stigao"?"blue":"violet"}`}>{r.appointment!.status}</span><button className="small-action" onClick={()=>markArrived(r)}>Stigao/la</button><button className="small-action done" onClick={()=>complete(r)}>Završi</button></div>;})}
          {requests.every(r=>!r.appointment)&&<Empty/>}
        </div>
      </section>}

      {page==="Arhiva" && <section className="content"><div className="welcome-row"><div><h2>Arhiva</h2><p>Arhivirani zahtjevi ostaju pretraživi i čuvaju historiju.</p></div></div><div className="toolbar"><div className="searchbox"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pretraga arhive..."/></div></div><RequestTable requests={visibleRequests} patients={patients} onSelect={setSelected} selected={selected}/></section>}

      {page==="Izvještaji" && <section className="content"><div className="welcome-row"><div><h2>Izvještaji</h2><p>Sažetak simuliranih podataka po statusima.</p></div><button className="outline" onClick={exportCsv}><Download size={16}/> Izvoz CSV</button></div><div className="stats"><Stat icon={<ClipboardList/>} label="Ukupno zahtjeva" value={requests.length} tone="blue" hint="Svi odjeli"/><Stat icon={<Clock3/>} label="Na čekanju" value={counts.waiting} tone="amber" hint="Aktivni predmeti"/><Stat icon={<CalendarDays/>} label="Zakazani" value={counts.booked} tone="violet" hint="Budući termini"/><Stat icon={<Check/>} label="Završeni" value={counts.done} tone="green" hint="Pregledi obavljeni"/></div><div className="panel"><div className="panel-title">Zahtjevi po klinici</div>{clinics.slice(0,8).map(c=><div className="bar-row" key={c}><span>{c}</span><div className="bar-track"><i style={{width:`${Math.max(2,requests.filter(r=>r.clinic===c).length/Math.max(1,requests.length)*100)}%`}}/></div><b>{requests.filter(r=>r.clinic===c).length}</b></div>)}</div></section>}

      {page==="Postavke" && <section className="content"><div className="welcome-row"><div><h2>Postavke sistema</h2><p>Početna konfiguracija i simulirani korisnički nalozi.</p></div></div><div className="panel"><div className="panel-title"><Users size={18}/> Demo korisnici i uloge</div>{staffUsers.map(s=><div className="staff-row" key={s.name}><span className="avatar">{s.name.split(" ").map(x=>x[0]).join("")}</span><div><b>{s.name}</b><small>{s.clinic} · {s.department}</small></div><span className="role-chip">{roleLabels[s.role]}</span></div>)}</div><div className="panel warning-panel"><b>Napomena za produkciju</b><p>Demo izbor uloge nije autentifikacija. Prije stvarnog rada potrebno je povezati provjereni sistem prijave, serversku kontrolu ovlaštenja, audit pristupa, enkripciju osjetljivih podataka i sigurnosne kopije.</p></div></section>}

      {selectedRequest && selectedPatient && <div className="drawer-backdrop" onClick={()=>setSelected(null)}><aside className="drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><div><small>DETALJI KONTROLNOG ZAHTJEVA</small><h2>{selectedPatient.firstName} {selectedPatient.lastName}</h2><span className="muted">{selectedPatient.patientNo} · {selectedPatient.phone}</span></div><button className="icon-button" onClick={()=>setSelected(null)}><X/></button></div><div className="drawer-body"><div className="detail-tags"><span className={`status ${statusClass[selectedRequest.status]}`}>{statusLabels[selectedRequest.status]}</span><span className="role-chip">{selectedRequest.specialty}</span></div><div className="detail-block"><label>Klinika / odjel</label><b>{selectedRequest.clinic}</b><span>{selectedRequest.department}</span></div><div className="detail-block"><label>Uputnica</label><b>{selectedRequest.referralRequired?"Potrebna":"Nije potrebna"} · {selectedRequest.referralIssued?"Izdata":"Nije izdata"}</b></div><div className="detail-block"><label>Kontakt</label><a href={`tel:${selectedPatient.phone}`}><Phone size={15}/> {selectedPatient.phone}</a></div>
        <div className="drawer-actions"><button className="outline" onClick={()=>logCall("Javio se")}><Phone size={15}/> Javio se</button><button className="outline" onClick={()=>logCall("Nije se javio")}>Nije se javio</button><button className="outline" onClick={()=>logCall("Odgodio")}>Odgodio</button></div>
        <button className="primary full" onClick={()=>{setForm(f=>({...f,doctor:selectedRequest.doctor||"Emir Softić"}));setModal("appointment");}}><CalendarDays size={16}/> Zakaži termin</button>
        {selectedRequest.appointment&&<div className="detail-block"><label>Termin</label><b>{selectedRequest.appointment.date} u {selectedRequest.appointment.time}</b><span>{selectedRequest.doctor} · {selectedRequest.appointment.room} · {selectedRequest.appointment.status}</span></div>}
        <div className="section-heading compact"><div><h3>Historija poziva</h3></div></div>{selectedRequest.calls.length?selectedRequest.calls.map((c,i)=><div className="history-item" key={i}><span className="history-dot"/><div><b>{c.outcome}</b><small>{c.date} · {c.by}</small></div></div>):<p className="muted">Još nema evidentiranih poziva.</p>}
        <div className="drawer-actions"><button className="outline" onClick={()=>{updateRequest(selectedRequest.id,{status:"arhiviran"});setSelected(null);notify("Zahtjev je arhiviran.");}}><Archive size={15}/> Arhiviraj zahtjev</button><button className="outline" onClick={()=>{updateRequest(selectedRequest.id,{status:"na_cekanju"});notify("Zahtjev vraćen na čekanje.");}}>Vrati na čekanje</button></div>
      </div></aside></div>}

      {modal && <div className="modal-backdrop" onClick={()=>setModal(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><small>UKC TUZLA · DEMO UNOS</small><h2>{modal==="patient"?"Novi pacijent":modal==="request"?"Novi kontrolni zahtjev":"Zakazivanje termina"}</h2></div><button className="icon-button" onClick={()=>setModal(null)}><X/></button></div>
        {modal==="patient"&&<div className="form-grid"><Field label="Ime *"><input value={form.firstName} onChange={e=>setForm(f=>({...f,firstName:e.target.value}))}/></Field><Field label="Prezime *"><input value={form.lastName} onChange={e=>setForm(f=>({...f,lastName:e.target.value}))}/></Field><Field label="Broj telefona *" wide><input value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="060-000-0000"/></Field><p className="form-note">JMBG i broj zdravstvene knjižice nisu uključeni u demo formu.</p><button className="primary full wide" onClick={addPatient}>Sačuvaj pacijenta i nastavi <ChevronDown size={16}/></button></div>}
        {modal==="request"&&<div className="form-grid"><Field label="Pacijent *" wide><select value={form.patientId} onChange={e=>setForm(f=>({...f,patientId:e.target.value}))}><option value="">Odaberite pacijenta</option>{patients.map(p=><option key={p.id} value={p.id}>{p.firstName} {p.lastName} · {p.patientNo}</option>)}</select></Field><Field label="Klinika" wide><select value={form.clinic} onChange={e=>setForm(f=>({...f,clinic:e.target.value,department:"Ambulanta"}))}>{clinics.map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Odjel / ambulanta"><input value={form.department} onChange={e=>setForm(f=>({...f,department:e.target.value}))}/></Field><Field label="Specijalnost"><input value={form.specialty} onChange={e=>setForm(f=>({...f,specialty:e.target.value}))}/></Field><Field label="Potrebna uputnica"><select value={form.referralRequired} onChange={e=>setForm(f=>({...f,referralRequired:e.target.value}))}><option value="da">Da</option><option value="ne">Ne</option></select></Field><Field label="Uputnica izdata"><select value={form.referralIssued} onChange={e=>setForm(f=>({...f,referralIssued:e.target.value}))}><option value="da">Da</option><option value="ne">Ne</option></select></Field><button className="primary full wide" onClick={addRequest}>Kreiraj kontrolni zahtjev</button></div>}
        {modal==="appointment"&&<div className="form-grid"><Field label="Doktor" wide><select value={form.doctor} onChange={e=>setForm(f=>({...f,doctor:e.target.value}))}>{staffUsers.filter(s=>s.role==="doctor").map(s=><option key={s.name}>{s.name}</option>)}</select></Field><Field label="Datum"><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></Field><Field label="Vrijeme"><select value={form.time} onChange={e=>setForm(f=>({...f,time:e.target.value}))}>{["08:00","08:20","08:40","09:00","09:20","09:40","10:00","10:20","10:40","11:00","11:20","11:40","12:00","12:20","12:40","13:00","13:20","13:40"].map(t=><option key={t}>{t}</option>)}</select></Field><p className="form-note wide">Demo provjera sprečava dupli termin istog doktora u istom datumu i vremenu. Produkcijska provjera se radi u bazi.</p><button className="primary full wide" onClick={book}>Potvrdi termin</button></div>}
      </div></div>}
      {toast&&<div className="toast"><Check size={17}/>{toast}</div>}
      <footer>UKC Tuzla · Evidencija kontrolnih pregleda <span>Verzija 1.0 · Simulacijsko okruženje</span></footer>
    </main>
  </div>;
}

function Stat({icon,label,value,tone,hint}:{icon:React.ReactNode,label:string,value:number,tone:string,hint:string}) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div><small>{label}</small><strong>{value}</strong><span>{hint}</span></div></div>;
}
function Field({label,children,wide=false}:{label:string,children:React.ReactNode,wide?:boolean}) { return <label className={`field ${wide?"wide":""}`}><span>{label}</span>{children}</label>; }
function Empty(){return <div className="empty"><CalendarDays size={24}/><b>Nema zakazanih termina</b><span>Termini će se prikazati ovdje kada budu zakazani.</span></div>;}
function RequestTable({requests,patients,onSelect,selected}:{requests:Request[],patients:Patient[],onSelect:(id:string)=>void,selected:string|null}) {
  if (!requests.length) return <div className="panel"><div className="empty"><Search size={24}/><b>Nema rezultata</b><span>Pokušajte promijeniti pretragu ili filter.</span></div></div>;
  return <div className="table-wrap"><table><thead><tr><th>PACIJENT</th><th>KLINIKA / ODJEL</th><th>STATUS</th><th>DATUM</th><th>DOKTOR / TERMIN</th><th/></tr></thead><tbody>{requests.map(r=>{const p=patients.find(x=>x.id===r.patientId);if(!p)return null;return <tr key={r.id} className={selected===r.id?"selected":""} onClick={()=>onSelect(r.id)}><td><div className="patient-cell"><span className="patient-avatar">{p.firstName[0]}{p.lastName[0]}</span><div><b>{p.firstName} {p.lastName}</b><small>{p.patientNo} · {p.phone}</small></div></div></td><td><b>{r.clinic}</b><small>{r.department} · {r.specialty}</small></td><td><span className={`status ${statusClass[r.status]}`}>{statusLabels[r.status]}</span></td><td>{r.createdAt}</td><td>{r.doctor?<><b>{r.doctor}</b><small>{r.appointment?.date} · {r.appointment?.time}</small></>:"—"}</td><td><button className="row-arrow" aria-label="Otvori detalje">›</button></td></tr>;})}</tbody></table></div>;
}