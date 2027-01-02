"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FolderOpen, ChevronDown, CircleUserRound, LayoutDashboard, Search, FileSearch, Sparkles, BookOpen, Link2, LogOut, UserRound, Bot } from "lucide-react";
import styles from "./UserMenu.module.css";

type UserMenuProps = {
  name: string;
  email: string;
  image?: string | null;
  signOutAction: () => Promise<void>;
};

const links = [
  { href: "/dashboard#projects", label: "Projects", icon: FolderOpen },
  { href: "/dashboard#integrations", label: "Integrations", icon: Link2 },
  { href: "/dashboard#account", label: "My account", icon: UserRound },
  { href: "/shops", label: "Shop Directory", icon: Search },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/keyword-research", label: "Keywords Explorer", icon: Search },
  { href: "/ai-small", label: "Snippet Preview", icon: Bot },
  { href: "/audit", label: "Site Audit", icon: FileSearch },
  { href: "/product-intelligence", label: "Product Intelligence", icon: Sparkles },
  { href: "/backlink-maker", label: "Backlinks", icon: Link2 },
  { href: "/blog", label: "Shopes Blog", icon: BookOpen },
];

export default function UserMenu({ name, email, image, signOutAction }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";

  useEffect(() => {
    function closeOnOutside(event: MouseEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && open) {setOpen(false);rootRef.current?.querySelector("button")?.focus()}
    }
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className={styles.root} ref={rootRef} onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))setOpen(false)}} onKeyDown={e=>{
      if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return
      e.preventDefault()
      const root=e.currentTarget
      setOpen(true)
      requestAnimationFrame(()=>{
        const rows=Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]'))
        if(!rows.length)return
        const index=rows.indexOf(document.activeElement as HTMLElement)
        const next=e.key==="Home"?0:e.key==="End"?rows.length-1:e.key==="ArrowDown"?(index+1)%rows.length:index<=0?rows.length-1:index-1
        rows[next].focus()
      })
    }}>
      <button className={styles.trigger} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className={styles.avatar}>
          {image ? <img src={image} alt="" referrerPolicy="no-referrer" /> : <span>{initials}</span>}
        </span>
        <span className={styles.triggerCopy}><strong>{name}</strong><small>My account</small></span>
        <ChevronDown className={open ? styles.chevronOpen : styles.chevron} size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.menu} role="menu" aria-label="User menu">
          <div className={styles.scroll}>
          <div className={styles.identity}>
            <span className={styles.identityAvatar}>
              {image ? <img src={image} alt="" referrerPolicy="no-referrer" /> : <CircleUserRound size={22} />}
            </span>
            <span className={styles.identityCopy}><strong>{name}</strong><small>{email || "Shopes account"}</small><em>Personal workspace · Free plan</em></span>
          </div>
          <div className={styles.divider} />
          <span className={styles.sectionLabel}>WORKSPACE</span>
          {links.map(({ href, label, icon: Icon }) => (
            <Link prefetch={false} key={href} href={href} className={styles.menuLink} role="menuitem" onClick={() => setOpen(false)}>
              <Icon size={16} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
          </div>
          <form action={signOutAction}>
            <button role="menuitem" className={styles.signOut} type="submit"><LogOut size={16} aria-hidden="true" /> Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
