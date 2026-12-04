'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Shield, Users, BookOpen, Swords, CalendarDays, Link as LinkIcon, LayoutDashboard, KeyRound, Search, Plus, X, Pencil, Trash2, Snowflake } from 'lucide-react';
import { emptyValues, entryName, fieldsFor, groups, sections, type Entry, type Group, type Records, type Values } from '@/lib/guild';

const icons = { home: LayoutDashboard, members: Users, builds: BookOpen, equipment: Swords, events: CalendarDays, resources: LinkIcon };
type View = Group | 'home';
const blankRecords = (): Records => ({ members: [], builds: [], equipment: [], events: [], resources: [] });
const dates = (value: string) => new Date(value).toLocaleString('es', {dateStyle: 'medium', timeStyle: 'short'});
function localTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function downloadEvent(entry: Entry) {
  const escape = (s: string) => s.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r?\n|\r/g, '\\n');
  const stamp = (s: string) => s.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const v = entry.values;
  const text = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Niflheim//Agenda//ES','BEGIN:VEVENT',
    'UID:' + entry.id + '@' + location.hostname, 'DTSTAMP:' + stamp(new Date().toISOString()),
    'DTSTART:' + stamp(v.when), 'SUMMARY:' + escape(v.name), 'LOCATION:' + escape(v.place || ''),
    'DESCRIPTION:' + escape(v.notes || ''), 'END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const url = URL.createObjectURL(new Blob([text], {type:'text/calendar;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url; a.download = 'niflheim-' + entry.id + '.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Dialog({title, close, children}: {title:string; close:()=>void; children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {const d = ref.current; d?.showModal(); return () => d?.close();}, []);
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();close();}} aria-labelledby="dialog-title">
    <div className="panel-head"><h2 id="dialog-title">{title}</h2><button className="icon" onClick={close} aria-label="Cerrar"><X/></button></div>{children}</dialog>;
}
type GuildResponse = {manage:boolean; entries:{section:Group; id:number; details:Values}[]};
async function api<T = {ok:boolean}>(path: string, key: string, options: RequestInit = {}) {
  const res = await fetch('/api/' + path, {...options, cache:'no-store', headers:{ 'Content-Type':'application/json', ...(key && {Authorization:'Bearer '+key}) }});
  if (res.status === 401) window.location.replace('/');
  const data = await res.json();
  if (!res.ok) throw Error((data as {error?:string})?.error || 'La operación falló.');
  return data as T;
}
function message(err: unknown) { return err instanceof Error ? err.message : 'Error de conexión.'; }

export default function Home() {
  const [view,setView] = useState<View>('home'), [data,setData] = useState<Records>(blankRecords);
  const [key,setKey] = useState(''), [manage,setManage] = useState(false), [unlock,setUnlock] = useState(false);
  const [keyInput,setKeyInput] = useState(''), [query,setQuery] = useState(''), [filter,setFilter] = useState('');
  const [loading,setLoading] = useState(true), [error,setError] = useState(''), [formError,setFormError] = useState('');
  const [busy,setBusy] = useState(false), [editor,setEditor] = useState<{group:Group; id?:number; values:Values}|null>(null);
  const refresh = useCallback(async (token: string) => {
    setLoading(true); setError('');
    const [guild,inventory] = await Promise.allSettled([api<GuildResponse>('guild', token), api<Record<string,unknown>[]>('equipment', token)]);
    const next = blankRecords(), errors: string[] = [];
    if (guild.status === 'fulfilled') {
      setManage(guild.value.manage);
      for (const row of guild.value.entries)
        if (groups.includes(row.section)) next[row.section].push({id:row.id,values:row.details});
    } else errors.push(message(guild.reason));
    if (inventory.status === 'fulfilled') next.equipment = inventory.value.map((row: Record<string,unknown>) => ({
      id:Number(row.id), values:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,String(v ?? '')]))
    }));
    else errors.push(message(inventory.reason));
    setError(errors.join(' ')); setData(next); setLoading(false);
  }, []);
  useEffect(()=>{void refresh(key);},[refresh,key]);
  useEffect(()=>{
    function route() {
      const hash = location.hash.slice(1) as Group;
      setView(groups.includes(hash) ? hash : 'home'); setQuery(''); setFilter('');
    }
    route(); window.addEventListener('hashchange',route); return ()=>window.removeEventListener('hashchange',route);
  },[]);
  function edit(group:Group, entry?:Entry) {
    setFormError('');
    const values = {...emptyValues(group), ...entry?.values};
    if (values.when) values.when = localTime(values.when);
    setEditor({group,id:entry?.id,values});
  }
  async function save(e:FormEvent) {
    e.preventDefault(); if (!editor || busy) return;
    setBusy(true);setFormError('');
    try {
      const {group,id} = editor, values = {...editor.values};
      if (values.when) values.when = new Date(values.when).toISOString();
      await api(group==='equipment'?'equipment':'guild',key,{method:'POST', body:JSON.stringify(group==='equipment'?{...values,id}:{group,id,values})});
      setEditor(null); await refresh(key);
    } catch(err) {setFormError(message(err));} finally {setBusy(false);}
  }
  async function remove(group:Group, entry:Entry) {
    if (!confirm('¿Eliminar «'+entryName(entry)+'»?')) return;
    try {
      await api((group==='equipment'?'equipment?':'guild?group='+group+'&')+'id='+entry.id,key,{method:'DELETE'});
      await refresh(key);
    } catch(err) {setError(message(err));}
  }
  async function authenticate(e:FormEvent) {
    e.preventDefault(); setBusy(true); setFormError('');
    try {
      if (!(await api<GuildResponse>('guild',keyInput)).manage) throw Error('Clave incorrecta o gestión sin configurar.');
      setManage(true); setKey(keyInput); setKeyInput(''); setUnlock(false);
    } catch(err) {setFormError(message(err));} finally {setBusy(false);}
  }
  function display(field:string,value:string) {
    if (field==='member') return data.members.find(m=>String(m.id)===value)?.values.character || 'Integrante retirado';
    if (field==='when') return dates(value);
    return value;
  }
  const events = [...data.events].sort((a,b)=>a.values.when.localeCompare(b.values.when));
  const upcoming = events.filter(e=>Date.parse(e.values.when)>=Date.now());
  const chosenFilter = {members:'status', builds:'mode', equipment:'character', events:'mode', resources:'category',home:''}[view];
  const entries = view==='home'?[]:view==='events'?events:data[view];
  const filtered = entries.filter(({values})=>(!filter||values[chosenFilter]===filter) &&
    Object.entries(values).some(([k,v])=>display(k,v).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  const title = view==='home'?'Panel del gremio':sections[view].title;
  return <div className="app">
    <aside><div className="brand"><Shield size={34}/><div>Niflheim<small>Ragnarok Origin Classic</small></div></div>
      <nav aria-label="Portal del gremio">{(['home',...groups] as View[]).map(g=>{
        const Icon=icons[g]; return <a key={g} href={'#'+g} aria-current={view===g?'page':undefined}><Icon size={18}/>{g==='home'?'Resumen':sections[g].title}</a>;
      })}</nav>
    </aside>
    <main><header><span><Snowflake size={17}/> Niflheim <b>/</b> {title}</span>
      <button className="quiet" onClick={()=>{if(manage && key){setManage(false);setKey('');}else if(!manage){setUnlock(true);setFormError('');}}} disabled={manage && !key}><KeyRound size={16}/>{manage?(key?'Cerrar gestión':'Gestión local'):'Acceso de gestión'}</button><form action="/auth/logout" method="post" style={{margin:0}}><button className="quiet">Cerrar sesión</button></form></header>
    <div className="content">{view==='home'?<>
      <section className="hero"><p>Ragnarok Origin Classic</p><h1>Niflheim</h1><div>Cuartel del gremio</div></section>
      <div className="heading"><h2>Estado del gremio</h2></div>
      <div className="metrics">{(['members','builds','equipment','events'] as Group[]).map(g=>{
        const Icon=icons[g];return <a href={'#'+g} key={g}><Icon size={20}/><strong>{loading||error?'—':g==='events'?upcoming.length:data[g].length}</strong><span>{g==='events'?'Próximas actividades':sections[g].title}</span></a>;
      })}</div>
      <div className="overview">{(['events','members'] as const).map(g=>{
        const list=g==='events'?upcoming:data.members.filter(m=>m.values.status==='Aspirante');
        return <section className="panel" key={g}><div className="panel-head"><h2>{g==='events'?'Próximas actividades':'Por incorporar'}</h2><a href={'#'+g}>{g==='events'?'Ver agenda':'Ver directorio'}</a></div>
          {loading?<p>Cargando…</p>:list.length?list.slice(0,4).map(row=><div className="line" key={row.id}><strong>{entryName(row)}</strong><small>{g==='events'?dates(row.values.when):row.values.job||row.values.role}</small></div>):<p>{error?'Datos pendientes de cargar.':g==='events'?'Aún no hay actividades programadas.':'No hay aspirantes pendientes.'}</p>}</section>;
      })}</div>
    </>:<><div className="section-title"><div><h1>{title}</h1><p>{sections[view].description}</p></div>{manage&&<button className="primary" onClick={()=>edit(view)}><Plus size={18}/>Agregar {sections[view].singular}</button>}</div>
      <div className="toolbar"><label className="search"><Search size={18}/><input aria-label="Buscar registros" placeholder={'Buscar en '+title.toLowerCase()} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <select aria-label="Filtrar registros" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todos</option>{[...new Set(entries.map(r=>r.values[chosenFilter]).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></div>
      {loading?<p>Cargando registros…</p>:filtered.length?<div className="cards">{filtered.map(entry=><article key={entry.id}>
        <div className="panel-head"><h2>{entryName(entry)}</h2>{manage&&<div className="actions"><button className="icon" aria-label={'Editar '+entryName(entry)} onClick={()=>edit(view,entry)}><Pencil size={16}/></button><button className="icon" aria-label={'Eliminar '+entryName(entry)} onClick={()=>remove(view,entry)}><Trash2 size={16}/></button></div>}</div>
        <dl>{fieldsFor(view).filter(f=>f.key!==fieldsFor(view)[0].key&&entry.values[f.key]&&f.key!=='url').map(f=><div key={f.key}><dt>{f.label}</dt><dd>{display(f.key,entry.values[f.key])}</dd></div>)}</dl>
        {view==='resources'&&<a href={entry.values.url} target="_blank" rel="noreferrer">Abrir recurso</a>}
        {view==='events'&&<button className="quiet" onClick={()=>downloadEvent(entry)}><CalendarDays size={16}/>Añadir al calendario</button>}
      </article>)}</div>:!error&&<div className="empty"><Shield/><h2>{entries.length?'Sin coincidencias':'Aún no hay registros'}</h2><p>{entries.length?'Prueba otro filtro o búsqueda.':manage?'Agrega el primer registro del gremio.':'Los registros del gremio aparecerán aquí.'}</p></div>}</>}
      {error&&<div className="error" role="alert">{error} <button onClick={()=>refresh(key)}>Reintentar</button></div>}</div></main>
    {editor&&<Dialog title={(editor.id?'Editar ':'Agregar ')+sections[editor.group].singular} close={()=>{if(!busy)setEditor(null);}}><form onSubmit={save}>
      {fieldsFor(editor.group).map(f=>{
        const props={value:editor.values[f.key]||'',required:f.required,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>setEditor({...editor,values:{...editor.values,[f.key]:e.target.value}})};
        return <label key={f.key}>{f.label}{f.required?' *':''}{f.options?<select {...props}>{f.options.map(v=><option key={v}>{v}</option>)}</select>:f.type==='member'?<select {...props}><option value="">Sin asignar</option>{data.members.map(m=><option key={m.id} value={m.id}>{entryName(m)}</option>)}</select>:f.type==='textarea'?<textarea {...props} maxLength={f.max??2000}/>:<input {...props} type={f.type||'text'} maxLength={f.max??100} min={f.type==='number'?0:undefined} max={f.type==='number'?f.max:undefined}/>}</label>;
      })}{formError&&<p role="alert" className="error">{formError}</p>}<button className="primary" disabled={busy}>{busy?'Guardando…':'Guardar'}</button></form></Dialog>}
    {unlock&&<Dialog title="Acceso de gestión" close={()=>{setUnlock(false);setKeyInput('');}}><form onSubmit={authenticate}><label>Clave del gremio<input required type="password" autoComplete="current-password" value={keyInput} onChange={e=>setKeyInput(e.target.value)}/></label>{formError&&<p role="alert" className="error">{formError}</p>}<button className="primary" disabled={busy}>Entrar</button></form></Dialog>}
  </div>;
}
