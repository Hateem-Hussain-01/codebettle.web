import { Bot, CheckCircle, Code2, GitBranch, Rocket } from 'lucide-react';
import { FULL_STACK_FINAL, FULL_STACK_ROADMAP, FULL_STACK_TRACKS } from '@/lib/full-stack-python-course';

function Card({label,title,text,topics}:{label:string;title:string;text:string;topics:readonly string[]}) {
  return <div className="rounded-2xl border border-dark-border bg-dark-card p-5">
    <p className="text-xs font-black uppercase tracking-widest text-primary-text">{label}</p>
    <h3 className="mt-2 text-lg font-black text-foreground">{title}</h3>
    <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
    <ul className="mt-4 space-y-2">{topics.map(t=><li key={t} className="flex gap-2 text-sm text-muted"><CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary-text"/>{t}</li>)}</ul>
  </div>;
}
export default function FullStackRoadmap(){
  return <section aria-label="Course roadmap" className="space-y-4">
    <div><h2 className="text-xl font-bold text-foreground">Your Learning Roadmap</h2><p className="mt-1 text-sm text-muted">Start with Python, choose your track, then ship real projects.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">{FULL_STACK_ROADMAP.map(m=><Card key={m.label} {...m}/>)}</div>
    <div className="flex items-center gap-3 py-1"><span className="h-px flex-1 bg-primary/40"/><span className="rounded-full border border-primary/40 bg-primary/10 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-primary-text">Choose one track</span><span className="h-px flex-1 bg-primary/40"/></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="relative"><Bot className="absolute right-4 top-4 h-6 w-6 text-primary-text"/><Card {...FULL_STACK_TRACKS[0]}/></div>
      <div className="relative"><Code2 className="absolute right-4 top-4 h-6 w-6 text-primary-text"/><Card {...FULL_STACK_TRACKS[1]}/></div>
    </div>
    <div className="relative"><GitBranch className="absolute right-4 top-4 h-6 w-6 text-primary-text"/><Rocket className="absolute right-12 top-4 h-6 w-6 text-primary-text"/><Card {...FULL_STACK_FINAL}/></div>
  </section>;
}
