import { keywordKey } from "./ads-planner.ts";
import { brandReport } from "./search-opportunities.ts";

export function publicBatch(keys:string[],known:ReadonlyMap<string,unknown>) {
  return [...new Set(keys.map(keywordKey))].filter(k=>
    k && !known.has(k) && k.length<=80 && k.split(" ").length<=10 &&
    !/[@<>]|https?:|site:|www\.|(?:\d[\s()+.-]*){8}|\b(?:token|password|secret|apikey)\b|[?&]\w+=/i.test(k)
  ).slice(0,100)
}

export function answerGaps(names:string,input:string){
  const samples=input.split(/^---\s*$/m).map(x=>x.trim()).filter(Boolean).slice(0,100)
  const results=samples.map((answer,i)=>{
    const [own,...others]=brandReport([],names,[answer])
    return {number:i+1,own:!!own?.mentioned,others:others.filter(x=>x.mentioned).map(x=>x.brand),answer}
  })
  return results.filter(x=>!x.own && x.others.length)
}

type Link={source:string;url:string}
export function referringDomains(reports:Link[][]){
  const latest=new Map<string,Link>()
  for(const report of reports)for(const row of report)if(!latest.has(row.source))latest.set(row.source,row)
  const groups=new Map<string,Set<string>>()
  for(const row of latest.values()){
    if(!row.url)continue
    try{
      const host=new URL(row.source).hostname.toLowerCase()
      if(!host)continue
      const pages=groups.get(host)??new Set<string>()
      pages.add(row.source)
      groups.set(host,pages)
    }catch{}
  }
  return [...groups].map(([domain,pages])=>({domain,count:pages.size,example:[...pages][0]})).sort((a,b)=>b.count-a.count||a.domain.localeCompare(b.domain))
}
