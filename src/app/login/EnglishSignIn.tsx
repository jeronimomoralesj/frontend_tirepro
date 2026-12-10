"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Sparkles } from "lucide-react";
import wordmark from "../../../public/logo_full.png";
import styles from "./english-sign-in.module.css";

export default function EnglishSignIn({ login }: { login: (email: string, password: string) => Promise<void> }) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Sign in to TirePro";
    return () => { if (document.title === "Sign in to TirePro") document.title = previousTitle; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setFailed(false);
    setBusy(true);
    try {
      await login(String(fields.get("email")).trim(), String(fields.get("password")));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <main lang="en" className={styles.page}>
      <header className={styles.header}>
        <a href="/us/" className={styles.brand}>
          <Image src={wordmark} width={139} height={55} alt="TirePro" priority />
        </a>
        <a href="/login?lang=es">Español</a>
      </header>
      <div className={styles.grid}>
        <section className={styles.card}>
          <a href="/us/" className={styles.back}><ArrowLeft size={15} /> Back to TirePro</a>
          <h1>Sign in to TirePro</h1>
          <p>Open your fleet workspace.</p>
          {failed && <p className={styles.error} role="alert">We couldn’t sign you in. Check your email and password, then try again.</p>}
          <form className={styles.form} onSubmit={submit} aria-busy={busy}>
            <label htmlFor="tp-en-email">Email address</label>
            <input id="tp-en-email" name="email" type="email" autoComplete="username" required />
            <div className={styles.inline}>
              <label htmlFor="tp-en-password">Password</label>
              <Link href="/forgot-password?lang=en">Forgot password?</Link>
            </div>
            <div className={styles.password}>
              <input id="tp-en-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required />
              <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(v => !v)}>
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <button className={styles.submit} disabled={busy} type="submit">
              {busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
            </button>
          </form>
          <p className={styles.help}>Need help getting access? <a href="mailto:info@tirepro.com.co">Contact TirePro</a></p>
        </section>
        <aside className={styles.art} aria-labelledby="fleet-preview-title">
          <div className={styles.artCopy}>
            <p>COMMERCIAL FLEET TIRE MANAGEMENT</p>
            <h2 id="fleet-preview-title">Know what’s happening at every wheel.</h2>
            <span>Track inspections, plan shop work, and see where your tire spend goes.</span>
          </div>
          <div className={styles.preview}>
            <div className={styles.previewTitle}><span>Fleet overview</span><small>SAMPLE DATA</small></div>
            <div className={styles.previewRows}>
              <div><span>Inspected</span><strong>24 tires</strong></div>
              <div><span>Shop follow-up</span><strong>3 tires</strong></div>
            </div>
            <div className={styles.ana}><Sparkles aria-hidden size={19} /> <span>Ana</span><p>Review steering-axle tread on truck 022.</p></div>
          </div>
        </aside>
      </div>
      <footer className={styles.footer}><a href="/us/legal/">Legal</a><a href="/us/legal/privacy/">Privacy</a></footer>
    </main>
  );
}
