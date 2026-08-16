"use client";

import { useEffect, useState } from "react";

type TrainingStatus = "not-started" | "working" | "mastered";
type Person = {
  id: string;
  name: string;
  role: string;
  startDate: string;
  statuses?: Record<string, TrainingStatus>;
  ratings?: Record<string, number>;
  notes?: string;
  excludedCategories?: string[];
};
type Setup = {
  businessName: string;
  businessType: string;
  team: Person[];
  completed: boolean;
  lastBackupAt?: string;
};

const STORAGE_KEY = "service-standard-onboarding-v1";
const LICENSE_STORAGE_KEY = "coaching-hospitality-license-v1";
const blankSetup: Setup = {
  businessName: "",
  businessType: "Restaurant",
  team: [],
  completed: false,
};

type LicenseState = "checking" | "locked" | "verifying" | "unlocked";
type SavedLicense = { key: string; verifiedAt: string };

async function requestLicenseVerification(licenseKey: string) {
  const response = await fetch("/api/license/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ licenseKey }),
  });
  const result = await response.json() as { valid?: boolean; message?: string };
  return {
    valid: response.ok && result.valid === true,
    message: result.message ?? "We could not verify that licence key.",
  };
}

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const initialsFor = (name: string) => name.trim().split(/\s+/).filter(Boolean).map((word) => word[0]).join("").toUpperCase();

type TrainingCategory = { id: string; name: string; short: string; icon: string; colour: string; topics: ReadonlyArray<readonly [string, string]> };

const trainingCategories: readonly TrainingCategory[] = [
  { id: "safety", name: "Food, Health & Safety", short: "Safety", icon: "♨", colour: "orange", topics: [
    ["safety-food", "Food safety essentials"], ["safety-allergens", "Allergen awareness"], ["safety-health", "Health & safety"], ["safety-hygiene", "Cleaning & hygiene"], ["safety-emergency", "Emergency procedures"], ["safety-equipment", "Safe equipment & chemical handling"], ["safety-incidents", "Incident reporting"],
  ] },
  { id: "leadership", name: "People Management & Leadership", short: "Leadership", icon: "◇", colour: "purple", topics: [
    ["lead-communication", "Clear communication"], ["lead-coaching", "Coaching & feedback"], ["lead-delegation", "Delegation"], ["lead-motivation", "Team motivation"], ["lead-performance", "Managing performance"], ["lead-conflict", "Handling conflict"], ["lead-example", "Leading by example"],
  ] },
  { id: "business", name: "Business & KPI Management", short: "Business", icon: "↗", colour: "gold", topics: [
    ["business-sales", "Sales awareness"], ["business-labour", "Labour management"], ["business-stock", "Stock & waste"], ["business-metrics", "Reading key metrics"], ["business-shift", "Planning a shift"], ["business-budget", "Forecasting & budgeting"], ["business-suppliers", "Purchasing & supplier awareness"],
  ] },
  { id: "hospitality", name: "Hospitality & Guest Experience", short: "Hospitality", icon: "♡", colour: "green", topics: [
    ["hosp-welcome", "Warm welcomes"], ["hosp-standards", "Service standards"], ["hosp-menu", "Menu knowledge"], ["hosp-feedback", "Handling feedback"], ["hosp-recovery", "Guest recovery"], ["hosp-recommendations", "Recommendations & suggestive selling"], ["hosp-section", "Section & table management"],
  ] },
  { id: "kitchen", name: "Kitchen & Cooking Skills", short: "Kitchen", icon: "⌁", colour: "blue", topics: [
    ["kitchen-setup", "Kitchen setup"], ["kitchen-knife", "Food preparation & mise en place"], ["kitchen-cooking", "Cooking standards"], ["kitchen-quality", "Quality control"], ["kitchen-close", "Close-down procedures"], ["kitchen-portion", "Portioning & waste control"], ["kitchen-equipment", "Equipment care & maintenance"],
  ] },
];

const behaviourAreas = [
  ["resilience", "Resilience", "Stays composed and adapts under pressure"],
  ["passion", "Passion & ownership", "Brings energy and takes responsibility"],
  ["problemSolving", "Problem solving", "Finds practical solutions independently"],
  ["reliability", "Reliability & punctuality", "Prepared, dependable and on time"],
  ["teamwork", "Teamwork & approachability", "Supportive, respectful and easy to work with"],
] as const;

const statusDetails: Record<TrainingStatus, { label: string; value: number }> = {
  "not-started": { label: "Not started", value: 0 },
  working: { label: "Working on it", value: 50 },
  mastered: { label: "Mastered", value: 100 },
};

const allTopics = trainingCategories.flatMap((category) => category.topics);
const getStatus = (person: Person, topicId: string) => person.statuses?.[topicId] ?? "not-started";
const categoryIsIncluded = (person: Person, categoryId: string) => !(person.excludedCategories ?? []).includes(categoryId);
const progressFor = (person: Person, category?: TrainingCategory) => {
  const topics = category
    ? categoryIsIncluded(person, category.id) ? category.topics : []
    : trainingCategories.filter((item) => categoryIsIncluded(person, item.id)).flatMap((item) => item.topics);
  if (!topics.length) return 0;
  return Math.round(topics.reduce((sum, topic) => sum + statusDetails[getStatus(person, topic[0])].value, 0) / topics.length);
};
const activeTopicsFor = (person: Person) => trainingCategories.filter((category) => categoryIsIncluded(person, category.id)).flatMap((category) => category.topics);
const masteredFor = (person: Person) => activeTopicsFor(person).filter((topic) => getStatus(person, topic[0]) === "mastered").length;

export default function Home() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<Setup>(blankSetup);
  const [loaded, setLoaded] = useState(false);
  const [licenseState, setLicenseState] = useState<LicenseState>("checking");
  const [licenseError, setLicenseError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setData(JSON.parse(saved));
    } catch {
      // A damaged local record should never prevent the app from opening.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;

    const checkSavedLicense = async () => {
      let saved: SavedLicense | null = null;
      try {
        const stored = localStorage.getItem(LICENSE_STORAGE_KEY);
        if (stored) saved = JSON.parse(stored) as SavedLicense;
      } catch {
        localStorage.removeItem(LICENSE_STORAGE_KEY);
      }

      if (!saved?.key) {
        if (active) setLicenseState("locked");
        return;
      }

      try {
        const result = await requestLicenseVerification(saved.key);
        if (!active) return;
        if (result.valid) {
          localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify({
            key: saved.key,
            verifiedAt: new Date().toISOString(),
          } satisfies SavedLicense));
          setLicenseState("unlocked");
        } else {
          localStorage.removeItem(LICENSE_STORAGE_KEY);
          setLicenseError(result.message);
          setLicenseState("locked");
        }
      } catch {
        if (!active) return;
        setLicenseError("We could not check your licence just now. Please try again.");
        setLicenseState("locked");
      }
    };

    void checkSavedLicense();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, loaded]);

  const unlock = async (licenseKey: string) => {
    setLicenseState("verifying");
    setLicenseError("");
    try {
      const result = await requestLicenseVerification(licenseKey);
      if (!result.valid) {
        setLicenseError(result.message);
        setLicenseState("locked");
        return;
      }
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify({
        key: licenseKey.trim().toUpperCase(),
        verifiedAt: new Date().toISOString(),
      } satisfies SavedLicense));
      setLicenseState("unlocked");
    } catch {
      setLicenseError("We could not check your licence just now. Please try again.");
      setLicenseState("locked");
    }
  };

  if (!loaded || licenseState === "checking") return <LicenseLoading />;

  if (licenseState !== "unlocked") {
    return (
      <LicenseGate
        verifying={licenseState === "verifying"}
        error={licenseError}
        onUnlock={unlock}
      />
    );
  }

  if (step === 0) {
    return (
      <Welcome
        hasProgress={Boolean(data.businessName || data.team.length)}
        completed={data.completed}
        onStart={() => setStep(data.completed ? 4 : data.businessName ? 2 : 1)}
      />
    );
  }

  if (step === 4) {
    return (
      <Dashboard
        data={data}
        setData={setData}
        home={() => setStep(0)}
        editSetup={() => setStep(1)}
      />
    );
  }

  return (
    <main className="onboarding">
      <TopBar step={step} onHome={() => setStep(0)} />
      {step < 3 && (
        <div className="stepper" aria-label={`Setup step ${step} of 2`}>
          <i style={{ width: `${step * 50}%` }} />
        </div>
      )}

      <section className="stage">
        {step === 1 && (
          <BusinessStep
            data={data}
            setData={setData}
            next={() => setStep(2)}
          />
        )}
        {step === 2 && (
          <TeamStep
            data={data}
            setData={setData}
            back={() => setStep(1)}
            finish={() => {
              setData((current) => ({ ...current, completed: true }));
              setStep(3);
            }}
          />
        )}
        {step === 3 && (
          <Complete
            data={data}
            open={() => setStep(4)}
            edit={() => setStep(1)}
            reset={() => {
              setData(blankSetup);
              setStep(0);
            }}
          />
        )}
      </section>
    </main>
  );
}

function LicenseLoading() {
  return (
    <main className="license-shell license-loading" aria-label="Checking licence">
      <Brand />
      <span className="license-spinner" />
      <p>Checking your access…</p>
    </main>
  );
}

function LicenseGate({
  verifying,
  error,
  onUnlock,
}: {
  verifying: boolean;
  error: string;
  onUnlock: (licenseKey: string) => Promise<void>;
}) {
  const [licenseKey, setLicenseKey] = useState("");

  return (
    <main className="license-shell">
      <header>
        <Brand />
        <span className="version license-version">Licensed access</span>
      </header>
      <section className="license-card">
        <span className="license-icon">✓</span>
        <p className="eyebrow">Welcome to Coaching Hospitality</p>
        <h1>Unlock your team tracker.</h1>
        <p className="license-intro">
          Enter the personal licence key from your Gumroad receipt. You only need
          to do this once on each browser you use.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (licenseKey.trim()) void onUnlock(licenseKey);
          }}
        >
          <label>
            Your licence key
            <input
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={licenseKey}
              onChange={(event) => setLicenseKey(event.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              aria-describedby={error ? "license-error" : "license-help"}
            />
          </label>
          {error ? (
            <p className="license-error" id="license-error" role="alert">{error}</p>
          ) : (
            <p className="license-help" id="license-help">
              You&apos;ll find this beneath “Licence key” on your purchase page.
            </p>
          )}
          <button className="primary license-button" disabled={verifying || !licenseKey.trim()}>
            {verifying ? "Checking licence…" : "Unlock my tracker"}
            {!verifying && <span>→</span>}
          </button>
        </form>
        <div className="license-privacy">
          <span>◉</span>
          <p>
            <b>Your team data stays on this device.</b>
            <br />
            Only your licence key is checked; no employee information is sent.
          </p>
        </div>
      </section>
      <footer>
        Purchased but can&apos;t find your key? Open your Gumroad receipt or library.
      </footer>
    </main>
  );
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={`brand ${light ? "brand-light" : ""}`}>
      <span className="brand-mark">CH</span>
      <b>
        Coaching Hospitality
        <small>Team development</small>
      </b>
    </span>
  );
}

function Welcome({
  hasProgress,
  completed,
  onStart,
}: {
  hasProgress: boolean;
  completed: boolean;
  onStart: () => void;
}) {
  return (
    <main className="welcome">
      <header>
        <Brand light />
        <span className="version">V1 · Private by design</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">A clearer path to a stronger team</p>
          <h1>
            Grow the people
            <br />
            behind great service.
          </h1>
          <p className="lead">
            A simple, practical development tracker for independent restaurants,
            cafés and hospitality teams.
          </p>
          <button className="primary large" onClick={onStart}>
            <span>
              {completed
                ? "Open my workspace"
                : hasProgress
                  ? "Continue setting up"
                  : "Set up my workspace"}
            </span>
            <b>→</b>
          </button>
          <p className="privacy">
            No account needed <i /> Your information stays on this device
          </p>
        </div>

        <div className="preview" aria-label="Example team development dashboard">
          <div className="preview-head">
            <span>Team development</span>
            <b>72%</b>
          </div>
          {[
            ["Food & safety", 86],
            ["Hospitality", 74],
            ["Leadership", 58],
            ["Business", 51],
          ].map(([label, value]) => (
            <div className="preview-row" key={label}>
              <p>
                <span>{label}</span>
                <b>{value}%</b>
              </p>
              <i>
                <b style={{ width: `${value}%` }} />
              </i>
            </div>
          ))}
          <div className="preview-foot">
            <span className="faces">
              AM<i>JK</i><i>+6</i>
            </span>
            <span>8 people developing</span>
          </div>
        </div>
      </section>

      <footer>Built for the rhythm of hospitality</footer>
    </main>
  );
}

function TopBar({ step, onHome }: { step: number; onHome: () => void }) {
  return (
    <>
      <header className="topbar">
        <button className="brand-button" onClick={onHome} aria-label="Return home">
          <Brand />
        </button>
        {step < 3 && (
          <p>
            Setup <b>{step}</b> of <b>2</b>
          </p>
        )}
        <span className="local">
          <i /> Saved on this device
        </span>
      </header>
    </>
  );
}

function BusinessStep({ data, setData, next }: any) {
  return (
    <div className="step-card">
      <div className="step-copy">
        <p className="eyebrow">Your workspace</p>
        <h1>Let&apos;s make it feel like yours.</h1>
        <p>
          Add a couple of details to personalise your tracker. You can change them
          later.
        </p>
      </div>

      <form
        className="form-card"
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
      >
        <label>
          Business or team name
          <input
            autoFocus
            required
            value={data.businessName}
            onChange={(event) =>
              setData((current: Setup) => ({
                ...current,
                businessName: event.target.value,
              }))
            }
            placeholder="e.g. The Willow Kitchen"
          />
          <small>This will appear at the top of your dashboard.</small>
        </label>

        <label>
          Type of business
          <select
            value={data.businessType}
            onChange={(event) =>
              setData((current: Setup) => ({
                ...current,
                businessType: event.target.value,
              }))
            }
          >
            <option>Restaurant</option>
            <option>Café</option>
            <option>Bar</option>
            <option>Pub</option>
            <option>Hotel</option>
            <option>Food hall</option>
            <option>Other hospitality business</option>
          </select>
        </label>

        <div className="info-box">
          <span>⌂</span>
          <p>
            <b>Your workspace is private to this browser.</b>
            <br />
            V1 doesn&apos;t use an account or send this information to a server.
          </p>
        </div>

        <div className="actions">
          <button className="primary" disabled={!data.businessName.trim()}>
            Continue <span>→</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function TeamStep({ data, setData, back, finish }: any) {
  const [form, setForm] = useState({
    name: "",
    role: "",
    startDate: new Date().toISOString().slice(0, 10),
  });

  const addPerson = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.role.trim()) return;
    setData((current: Setup) => ({
      ...current,
      team: [
        ...current.team,
        {
          id: makeId(),
          name: form.name.trim(),
          role: form.role.trim(),
          startDate: form.startDate,
        },
      ],
    }));
    setForm({
      name: "",
      role: "",
      startDate: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div className="wide-step">
      <div className="step-copy centered">
        <p className="eyebrow">Build your team</p>
        <h1>Who are you developing?</h1>
        <p>Add your first people now, or begin with one and add the rest later.</p>
      </div>

      <div className="team-layout">
        <form className="add-card" onSubmit={addPerson}>
          <h2>Add a team member</h2>
          <label>
            Full name
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Alex Morgan"
            />
          </label>
          <label>
            Role
            <input
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
              placeholder="e.g. Chef de Partie"
            />
          </label>
          <label>
            Employment start date
            <input
              type="date"
              value={form.startDate}
              onChange={(event) =>
                setForm({ ...form, startDate: event.target.value })
              }
            />
          </label>
          <button
            className="secondary add"
            disabled={!form.name.trim() || !form.role.trim()}
          >
            ＋ Add to team
          </button>
        </form>

        <section className="team-card">
          <div className="team-card-head">
            <h2>Your team</h2>
            <span>{data.team.length} added</span>
          </div>
          {data.team.length === 0 ? (
            <div className="empty">
              <span>◎</span>
              <p>No one added yet</p>
              <small>Your first team member will appear here.</small>
            </div>
          ) : (
            <div className="people">
              {data.team.map((person: Person) => (
                <div key={person.id}>
                  <span className="avatar">
                    {person.name
                      .split(" ")
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                  <p>
                    <b>{person.name}</b>
                    <small>{person.role}</small>
                  </p>
                  <button
                    type="button"
                    aria-label={`Remove ${person.name}`}
                    onClick={() =>
                      setData((current: Setup) => ({
                        ...current,
                        team: current.team.filter((item) => item.id !== person.id),
                      }))
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="actions split">
        <button className="link" onClick={back}>← Back</button>
        <div>
          {data.team.length === 0 && (
            <button className="link" onClick={finish}>Skip for now</button>
          )}
          <button className="primary" onClick={finish}>
            Finish setup <span>→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function Complete({ data, open, edit, reset }: any) {
  return (
    <div className="complete">
      <span className="success">✓</span>
      <p className="eyebrow">Workspace ready</p>
      <h1>{data.businessName || "Your team"} is ready to grow.</h1>
      <p>
        You&apos;ve created a development workspace for {data.businessType.toLowerCase()}
        {data.team.length
          ? ` with ${data.team.length} team member${data.team.length === 1 ? "" : "s"}.`
          : ". You can add your team from the dashboard later."}
      </p>

      <div className="summary">
        <div><small>Workspace</small><b>{data.businessName || "Not named"}</b></div>
        <div><small>Business type</small><b>{data.businessType}</b></div>
        <div><small>Team members</small><b>{data.team.length}</b></div>
      </div>

      <button
        className="primary large"
        onClick={open}
      >
        <span>Open my dashboard</span><b>→</b>
      </button>
      <button className="link edit" onClick={edit}>Review setup</button>
      <p className="next-note">Setup is saved automatically on this device.</p>
      <button className="reset" onClick={reset}>Reset this demo</button>
    </div>
  );
}

const developmentAreas = trainingCategories;

function Dashboard({ data, setData, home, editSetup }: any) {
  const [view, setView] = useState<"overview" | "team" | "training" | "employee" | "data">("overview");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const visibleTeam = data.team.filter((person: Person) =>
    `${person.name} ${person.role}`.toLowerCase().includes(query.toLowerCase()),
  );
  const selectedPerson = data.team.find((person: Person) => person.id === selectedId) ?? null;
  const teamProgress = data.team.length ? Math.round(data.team.reduce((sum: number, person: Person) => sum + progressFor(person), 0) / data.team.length) : 0;
  const totalMastered = data.team.reduce((sum: number, person: Person) => sum + masteredFor(person), 0);

  const openAdd = () => { setEditing(null); setModal(true); };
  const openEdit = (person: Person) => { setEditing(person); setModal(true); };
  const openRecord = (person: Person) => { setSelectedId(person.id); setView("employee"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const updatePerson = (id: string, update: (person: Person) => Person) => setData((current: Setup) => ({ ...current, team: current.team.map((person) => person.id === id ? update(person) : person) }));
  const savePerson = (person: Omit<Person, "id">) => {
    setData((current: Setup) => ({
      ...current,
      team: editing
        ? current.team.map((item) => item.id === editing.id ? { ...item, ...person } : item)
        : [...current.team, { ...person, id: makeId() }],
    }));
    setModal(false);
  };
  const removePerson = (person: Person) => {
    if (!window.confirm(`Remove ${person.name} from this workspace?`)) return;
    setData((current: Setup) => ({
      ...current,
      team: current.team.filter((item) => item.id !== person.id),
    }));
  };

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <button className="sidebar-brand" onClick={home}><Brand /></button>
        <nav aria-label="Dashboard navigation">
          <button className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}><span>⌂</span> Overview</button>
          <button className={view === "team" ? "active" : ""} onClick={() => setView("team")}><span>◎</span> My team</button>
          <button className={view === "training" || view === "employee" ? "active" : ""} onClick={() => setView("training")}><span>◇</span> Training records</button>
          <button className={view === "data" ? "active" : ""} onClick={() => setView("data")}><span>↥</span> Data & backup</button>
        </nav>
        <div className="workspace-card">
          <span>{initialsFor(data.businessName)}</span>
          <p><b>{data.businessName}</b><small>{data.businessType}</small></p>
          <button onClick={editSetup} aria-label="Edit workspace">•••</button>
        </div>
        <p className="device-save"><i /> Saved on this device</p>
      </aside>

      <main className="dashboard-main">
        {view === "overview" ? (
          <>
            <header className="dashboard-head">
              <div><p className="eyebrow">Team snapshot</p><h1>Good to see you.</h1><p>Here&apos;s how {data.businessName}&apos;s development journey is taking shape.</p></div>
              <button className="primary" onClick={openAdd}>＋ Add team member</button>
            </header>

            <section className="metric-grid">
              <Metric label="Team members" value={data.team.length} note="Active development records" tone="dark" />
              <Metric label="Overall progress" value={`${teamProgress}%`} note={teamProgress ? "Across the whole team" : "Ready for first assessments"} tone="green" />
              <Metric label="Skills mastered" value={totalMastered} note="Across each person's included topics" tone="orange" />
              <Metric label="Training areas" value="5" note="Your fixed development framework" tone="purple" />
            </section>

            <section className="overview-grid">
              <div className="dash-panel team-progress-panel">
                <div className="panel-heading"><div><h2>Team development</h2><p>Everyone in your workspace</p></div><button onClick={() => setView("team")}>View all →</button></div>
                {data.team.length ? (
                  <div className="dash-people">
                    {data.team.slice(0, 5).map((person: Person) => (
                      <button key={person.id} onClick={() => openRecord(person)}>
                        <Avatar person={person} />
                        <span><b>{person.name}</b><small>{person.role}</small></span>
                        <i><b style={{ width: `${progressFor(person)}%` }} /></i>
                        <strong>{progressFor(person) ? `${progressFor(person)}% complete` : "Ready to assess"}</strong><em>›</em>
                      </button>
                    ))}
                  </div>
                ) : (
                  <DashboardEmpty add={openAdd} />
                )}
              </div>

              <aside className="dash-panel next-step-panel">
                <span className="next-icon">◇</span>
                <p className="eyebrow">Next milestone</p>
                <h2>Start their development records.</h2>
                <p>Open a team member to score their training topics, discuss behaviours and record coaching notes.</p>
                <button className="next-action" onClick={() => setView("training")}>Open training records →</button>
                <div><span>Stage 3</span><b>Employee records are ready</b></div>
              </aside>
            </section>

            <section className="dash-panel areas-panel">
              <div className="panel-heading"><div><h2>Team progress by training area</h2><p>The average completion score for everyone who has that area included in their record.</p></div><span className="fixed-pill">Team averages</span></div>
              <div className="area-grid">
                {developmentAreas.map((area) => { const includedPeople = data.team.filter((person: Person) => categoryIsIncluded(person, area.id)); const areaProgress = includedPeople.length ? Math.round(includedPeople.reduce((sum: number, person: Person) => sum + progressFor(person, area), 0) / includedPeople.length) : 0; return (
                  <article key={area.name}>
                    <span className={`area-icon ${area.colour}`}>{area.icon}</span>
                    <p>{area.short}</p><b>{areaProgress}% <em>team average</em></b>
                    <i><b style={{ width: `${areaProgress}%` }} /></i><small>{includedPeople.length} of {data.team.length} people included</small>
                  </article>
                )})}
              </div>
            </section>
          </>
        ) : view === "team" ? (
          <>
            <header className="dashboard-head">
              <div><p className="eyebrow">People</p><h1>My team</h1><p>Add people and keep the basic details of your team up to date.</p></div>
              <button className="primary" onClick={openAdd}>＋ Add team member</button>
            </header>
            <section className="dash-panel directory-panel">
              <div className="directory-tools"><label><span>⌕</span><input aria-label="Search team" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or role" /></label><span>{visibleTeam.length} team member{visibleTeam.length === 1 ? "" : "s"}</span></div>
              {visibleTeam.length ? (
                <div className="directory-table">
                  <div className="directory-row labels"><span>Team member</span><span>Start date</span><span>Development</span><span>Actions</span></div>
                  {visibleTeam.map((person: Person) => (
                    <div className="directory-row" key={person.id}>
                      <span className="directory-person"><Avatar person={person} /><span><b>{person.name}</b><small>{person.role}</small></span></span>
                      <span>{formatDate(person.startDate)}</span>
                      <button className="record-progress" onClick={() => openRecord(person)}>{progressFor(person)}% complete</button>
                      <span className="row-actions"><button onClick={() => openRecord(person)}>Open</button><button onClick={() => openEdit(person)}>Edit</button><button className="delete" onClick={() => removePerson(person)}>Remove</button></span>
                    </div>
                  ))}
                </div>
              ) : data.team.length ? (
                <div className="no-results"><b>No matches found</b><p>Try a different name or role.</p></div>
              ) : <DashboardEmpty add={openAdd} />}
            </section>
          </>
        ) : view === "training" ? (
          <TrainingRecords people={data.team} open={openRecord} add={openAdd} />
        ) : view === "data" ? (
          <DataAndBackup data={data} setData={setData} resetWorkspace={() => { setData(blankSetup); home(); }} />
        ) : selectedPerson ? (
          <EmployeeRecord person={selectedPerson} update={(update) => updatePerson(selectedPerson.id, update)} back={() => setView("training")} edit={() => openEdit(selectedPerson)} />
        ) : (
          <TrainingRecords people={data.team} open={openRecord} add={openAdd} />
        )}
      </main>

      {modal && <PersonModal person={editing} close={() => setModal(false)} save={savePerson} />}
    </div>
  );
}

function DataAndBackup({ data, setData, resetWorkspace }: { data: Setup; setData: React.Dispatch<React.SetStateAction<Setup>>; resetWorkspace: () => void }) {
  const [message, setMessage] = useState("");
  const [pendingRestore, setPendingRestore] = useState<{ data: Setup; exportedAt?: string } | null>(null);
  const [restoreError, setRestoreError] = useState("");
  const [showReset, setShowReset] = useState(false);
  const [resetText, setResetText] = useState("");
  const completedTopics = data.team.reduce((sum, person) => sum + activeTopicsFor(person).filter((topic) => getStatus(person, topic[0]) !== "not-started").length, 0);
  const masteredTopics = data.team.reduce((sum, person) => sum + masteredFor(person), 0);
  const filenameBase = data.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "coaching-hospitality";

  const showMessage = (text: string) => { setMessage(text); window.setTimeout(() => setMessage(""), 2800); };
  const exportSpreadsheet = () => {
    downloadFile(`${filenameBase}-team-development-${todayStamp()}.csv`, buildTeamCsv(data), "text/csv;charset=utf-8");
    showMessage("Excel-compatible report downloaded");
  };
  const exportBackup = () => {
    const timestamp = new Date().toISOString();
    const updated = { ...data, lastBackupAt: timestamp };
    setData(updated);
    downloadFile(`${filenameBase}-backup-${todayStamp()}.json`, JSON.stringify({ product: "Coaching Hospitality", formatVersion: 1, exportedAt: timestamp, data: updated }, null, 2), "application/json");
    showMessage("Complete workspace backup downloaded");
  };
  const readBackup = async (file?: File) => {
    if (!file) return;
    setRestoreError("");
    setPendingRestore(null);
    try {
      const parsed = JSON.parse(await file.text());
      const restored = normaliseBackup(parsed);
      setPendingRestore({ data: restored, exportedAt: typeof parsed?.exportedAt === "string" ? parsed.exportedAt : undefined });
    } catch {
      setRestoreError("That file isn't a valid Coaching Hospitality backup.");
    }
  };
  const applyRestore = () => {
    if (!pendingRestore) return;
    setData(pendingRestore.data);
    setPendingRestore(null);
    showMessage("Workspace restored successfully");
  };

  return <>
    <header className="dashboard-head">
      <div><p className="eyebrow">Your information</p><h1>Data & backup</h1><p>Take your records with you, create a safety copy or restore another workspace.</p></div>
      <span className="data-health"><i /> All changes saved locally</span>
    </header>

    <section className="data-summary">
      <div><small>Team members</small><b>{data.team.length}</b></div>
      <div><small>Topics in development</small><b>{completedTopics}</b></div>
      <div><small>Skills mastered</small><b>{masteredTopics}</b></div>
      <div><small>Latest backup</small><b className={data.lastBackupAt ? "" : "backup-needed"}>{data.lastBackupAt ? formatDateTime(data.lastBackupAt) : "Not backed up yet"}</b></div>
    </section>

    <section className="data-actions-grid">
      <article className="dash-panel data-action-card">
        <span className="data-action-icon export">↗</span>
        <p className="eyebrow">Work with your data</p><h2>Export for Excel</h2>
        <p>Download one complete spreadsheet containing people, category percentages, all 35 training statuses, behaviours, superpowers and notes.</p>
        <button className="primary" onClick={exportSpreadsheet} disabled={!data.team.length}>Download CSV report</button>
        <small>{data.team.length ? `${data.team.length} employee row${data.team.length === 1 ? "" : "s"} · Opens in Excel, Numbers or Sheets` : "Add a team member before exporting"}</small>
      </article>

      <article className="dash-panel data-action-card">
        <span className="data-action-icon backup">↓</span>
        <p className="eyebrow">Protect your workspace</p><h2>Download a backup</h2>
        <p>Save every employee, training score, behaviour rating, note and pathway setting in one portable file.</p>
        <button className="secondary" onClick={exportBackup}>Download complete backup</button>
        <small>{data.lastBackupAt ? `Last backed up ${formatDateTime(data.lastBackupAt)}` : "Recommended before clearing browser data or moving device"}</small>
      </article>

      <article className="dash-panel data-action-card restore-card">
        <span className="data-action-icon restore">↥</span>
        <p className="eyebrow">Move or recover</p><h2>Restore a backup</h2>
        <p>Choose a Coaching Hospitality backup. You&apos;ll see its business and team size before anything is replaced.</p>
        <label className="restore-picker">Choose backup file<input type="file" accept="application/json,.json" onChange={(event) => { readBackup(event.target.files?.[0]); event.target.value = ""; }} /></label>
        {restoreError && <p className="restore-error">{restoreError}</p>}
        {pendingRestore && <div className="restore-preview"><p><span className="restore-avatar">{initialsFor(pendingRestore.data.businessName)}</span><span><b>{pendingRestore.data.businessName}</b><small>{pendingRestore.data.team.length} team member{pendingRestore.data.team.length === 1 ? "" : "s"}{pendingRestore.exportedAt ? ` · ${formatDateTime(pendingRestore.exportedAt)}` : ""}</small></span></p><div><button className="link" onClick={() => setPendingRestore(null)}>Cancel</button><button className="primary" onClick={applyRestore}>Restore this workspace</button></div></div>}
        {!pendingRestore && <small>Only valid Coaching Hospitality JSON backups are accepted</small>}
      </article>
    </section>

    <section className="local-data-note"><span>⌂</span><div><h3>Private by design</h3><p>Your live workspace remains in this browser. The downloaded backup is what lets you recover it or move it to another device.</p></div><b>{data.lastBackupAt ? "Backup created" : "Backup recommended"}</b></section>

    <section className={`danger-zone ${showReset ? "open" : ""}`}>
      <div><p className="eyebrow">Danger zone</p><h2>Reset this workspace</h2><p>Permanently remove the local business, team and development records from this browser.</p></div>
      {!showReset ? <button className="danger-outline" onClick={() => setShowReset(true)}>Review reset option</button> : <div className="reset-confirm"><label>Type <b>{data.businessName}</b> to confirm<input value={resetText} onChange={(event) => setResetText(event.target.value)} /></label><button className="link" onClick={() => { setShowReset(false); setResetText(""); }}>Cancel</button><button className="danger-button" disabled={resetText !== data.businessName} onClick={() => { if (window.confirm("This will permanently erase this local workspace. Continue?")) resetWorkspace(); }}>Permanently reset</button></div>}
    </section>

    {message && <div className="data-toast" role="status">✓ {message}</div>}
  </>;
}

function TrainingRecords({ people, open, add }: { people: Person[]; open: (person: Person) => void; add: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = people.filter((person) => `${person.name} ${person.role}`.toLowerCase().includes(query.toLowerCase()));
  const average = people.length ? Math.round(people.reduce((sum, person) => sum + progressFor(person), 0) / people.length) : 0;
  return <>
    <header className="dashboard-head">
      <div><p className="eyebrow">Development records</p><h1>Training records</h1><p>Open a team member to review their skills, behaviours and coaching notes.</p></div>
      <button className="primary" onClick={add}>＋ Add team member</button>
    </header>
    <section className="record-summary">
      <div><small>Team progress</small><b>{average}%</b></div>
      <div><small>People developing</small><b>{people.length}</b></div>
      <div><small>Topics available</small><b>{allTopics.length}</b></div>
      <div><small>Skills mastered</small><b>{people.reduce((sum, person) => sum + masteredFor(person), 0)}</b></div>
    </section>
    <section className="dash-panel records-panel">
      <div className="records-toolbar"><label><span>⌕</span><input aria-label="Search training records" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or role" /></label><span>{filtered.length} record{filtered.length === 1 ? "" : "s"}</span></div>
      {filtered.length ? <div className="record-grid">{filtered.map((person) => <button key={person.id} onClick={() => open(person)}><div className="record-card-top"><Avatar person={person} /><span><b>{person.name}</b><small>{person.role}</small></span><em>›</em></div><div className="record-percent"><strong>{progressFor(person)}%</strong><span>overall progress</span></div><i><b style={{ width: `${progressFor(person)}%` }} /></i><div className="record-card-foot"><span>{masteredFor(person)} mastered</span><span>{activeTopicsFor(person).filter((topic) => getStatus(person, topic[0]) === "working").length} in progress</span></div></button>)}</div> : people.length ? <div className="no-results"><b>No matches found</b><p>Try a different name or role.</p></div> : <DashboardEmpty add={add} />}
    </section>
  </>;
}

function EmployeeRecord({ person, update, back, edit }: { person: Person; update: (update: (person: Person) => Person) => void; back: () => void; edit: () => void }) {
  const [tab, setTab] = useState<"training" | "behaviours" | "notes">("training");
  const overall = progressFor(person);
  const ratedBehaviours = behaviourAreas.filter(([id]) => person.ratings?.[id] != null);
  const behaviourAverage = ratedBehaviours.length ? (ratedBehaviours.reduce((sum, [id]) => sum + (person.ratings?.[id] ?? 0), 0) / ratedBehaviours.length).toFixed(1) : "—";
  const superPower = [...ratedBehaviours].sort((a, b) => (person.ratings?.[b[0]] ?? 0) - (person.ratings?.[a[0]] ?? 0))[0];
  const setStatus = (topicId: string, status: TrainingStatus) => update((current) => ({ ...current, statuses: { ...(current.statuses ?? {}), [topicId]: status } }));
  const setRating = (id: string, rating: number) => update((current) => ({ ...current, ratings: { ...(current.ratings ?? {}), [id]: rating } }));
  const toggleCategory = (categoryId: string) => update((current) => {
    const excluded = current.excludedCategories ?? [];
    return { ...current, excludedCategories: excluded.includes(categoryId) ? excluded.filter((id) => id !== categoryId) : [...excluded, categoryId] };
  });

  return <>
    <button className="record-back" onClick={back}>← Back to training records</button>
    <header className="employee-header">
      <Avatar person={person} />
      <div className="employee-identity"><p className="eyebrow">Development record</p><h1>{person.name}</h1><p>{person.role} · Started {formatDate(person.startDate)}</p></div>
      <div className="employee-progress"><span className="progress-ring" style={{ "--record-progress": `${overall * 3.6}deg` } as React.CSSProperties}><b>{overall}%</b></span><small>Overall progress</small></div>
      <button className="secondary" onClick={edit}>Edit details</button>
    </header>

    <section className="employee-stats">
      <div><small>Topics mastered</small><b>{masteredFor(person)}<span> / {activeTopicsFor(person).length}</span></b></div>
      <div><small>Working on</small><b>{activeTopicsFor(person).filter((topic) => getStatus(person, topic[0]) === "working").length}</b></div>
      <div><small>Behaviour average</small><b>{behaviourAverage}<span>{behaviourAverage === "—" ? "" : " / 10"}</span></b></div>
      <div className="superpower-stat"><small>This employee&apos;s superpower</small><b>{superPower?.[1] ?? "Rate behaviours to reveal"}</b></div>
    </section>

    <nav className="record-tabs" aria-label="Employee record sections">
      <button className={tab === "training" ? "active" : ""} onClick={() => setTab("training")}>Training progress</button>
      <button className={tab === "behaviours" ? "active" : ""} onClick={() => setTab("behaviours")}>Core behaviours</button>
      <button className={tab === "notes" ? "active" : ""} onClick={() => setTab("notes")}>Manager notes</button>
    </nav>

    {tab === "training" && <><div className="pathway-options"><section className="pathway-toggle"><div><span className="area-icon green">♡</span><p><b>Include Hospitality & Guest Experience</b><small>Untick this for back-of-house roles. Guest-facing topics will be removed from {person.name}&apos;s overall score.</small></p></div><label className="switch"><input type="checkbox" checked={categoryIsIncluded(person, "hospitality")} onChange={() => toggleCategory("hospitality")} /><span /></label></section><section className="pathway-toggle"><div><span className="area-icon blue">⌁</span><p><b>Include Kitchen & Cooking Skills</b><small>Untick this for front-of-house roles. Kitchen topics will be removed from {person.name}&apos;s overall score.</small></p></div><label className="switch"><input type="checkbox" checked={categoryIsIncluded(person, "kitchen")} onChange={() => toggleCategory("kitchen")} /><span /></label></section></div><div className="training-stack">{trainingCategories.map((category) => {
      const categoryScore = progressFor(person, category);
      const categoryMastered = category.topics.filter((topic) => getStatus(person, topic[0]) === "mastered").length;
      if (!categoryIsIncluded(person, category.id)) return <section className="dash-panel training-category disabled-category" key={category.id}><div className="disabled-summary"><span className={`area-icon ${category.colour}`}>{category.icon}</span><span><b>{category.name}</b><small>Not included in this employee&apos;s pathway</small></span><strong>Excluded</strong></div></section>;
      return <details className="dash-panel training-category" key={category.id} open>
        <summary><span className={`area-icon ${category.colour}`}>{category.icon}</span><span><b>{category.name}</b><small>{categoryMastered} of {category.topics.length} topics mastered</small></span><strong>{categoryScore}%</strong><em>⌄</em></summary>
        <div className="training-topics">{category.topics.map(([topicId, topicName]) => <div className="training-topic" key={topicId}><span><b>{topicName}</b><small>{statusDetails[getStatus(person, topicId)].value}% contribution</small></span><div className="status-control">{(Object.keys(statusDetails) as TrainingStatus[]).map((status) => <button key={status} className={getStatus(person, topicId) === status ? `selected ${status}` : ""} onClick={() => setStatus(topicId, status)}>{statusDetails[status].label}</button>)}</div></div>)}</div>
      </details>;
    })}</div></>}

    {tab === "behaviours" && <section className="dash-panel behaviour-record"><div className="panel-heading"><div><h2>Core behaviours</h2><p>Rate what you consistently observe from 1 (needs support) to 10 (a clear strength).</p></div><span className="behaviour-average">{behaviourAverage}<small>{behaviourAverage === "—" ? "Not rated" : " average"}</small></span></div>{behaviourAreas.map(([id, name, description]) => <div className="behaviour-row" key={id}><div><b>{name}</b><small>{description}</small></div><div className="rating-scale" aria-label={`${name} rating`}>{Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => <button key={rating} className={person.ratings?.[id] === rating ? "selected" : ""} onClick={() => setRating(id, rating)} aria-label={`Rate ${name} ${rating} out of 10`}>{rating}</button>)}</div><strong>{person.ratings?.[id] ?? "—"}<small>/10</small></strong></div>)}</section>}

    {tab === "notes" && <section className="dash-panel manager-notes"><div className="panel-heading"><div><h2>Manager notes</h2><p>Keep useful coaching context, recent wins and agreed next steps.</p></div></div><textarea aria-label="Manager notes" value={person.notes ?? ""} onChange={(event) => update((current) => ({ ...current, notes: event.target.value }))} placeholder="Add a development note…" /><div className="notes-save"><span><i /> Saved automatically</span><small>Keep notes constructive, specific and useful.</small></div></section>}
  </>;
}

function Metric({ label, value, note, tone }: { label: string; value: string | number; note: string; tone: string }) {
  return <article className={`metric ${tone}`}><p>{label}</p><b>{value}</b><small>{note}</small></article>;
}

function Avatar({ person }: { person: Person }) {
  return <span className="avatar">{person.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>;
}

function DashboardEmpty({ add }: { add: () => void }) {
  return <div className="dashboard-empty"><span>◎</span><b>Build your team</b><p>Add your first person to begin their development journey.</p><button className="secondary" onClick={add}>＋ Add team member</button></div>;
}

function PersonModal({ person, close, save }: { person: Person | null; close: () => void; save: (person: Omit<Person, "id">) => void }) {
  const [form, setForm] = useState({ name: person?.name ?? "", role: person?.role ?? "", startDate: person?.startDate ?? new Date().toISOString().slice(0, 10) });
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><form className="person-modal" onSubmit={(event) => { event.preventDefault(); if (form.name.trim() && form.role.trim()) save({ name: form.name.trim(), role: form.role.trim(), startDate: form.startDate }); }}><header><div><p className="eyebrow">Team details</p><h2>{person ? "Edit team member" : "Add team member"}</h2></div><button type="button" onClick={close} aria-label="Close">×</button></header><label>Full name<input autoFocus required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Alex Morgan" /></label><label>Role<input required value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} placeholder="e.g. Chef de Partie" /></label><label>Employment start date<input required type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} /></label><footer><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary">{person ? "Save changes" : "Add to team"}</button></footer></form></div>;
}

function formatDate(date: string) {
  if (!date) return "Not set";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00`));
}

function formatDateTime(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(parsed);
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function superPowerFor(person: Person) {
  return [...behaviourAreas]
    .filter(([id]) => person.ratings?.[id] != null)
    .sort((a, b) => (person.ratings?.[b[0]] ?? 0) - (person.ratings?.[a[0]] ?? 0))[0]?.[1] ?? "Not rated";
}

function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

function buildTeamCsv(data: Setup) {
  const headers = [
    "Employee name", "Role", "Employment start date", "Overall progress", "Kitchen skills included",
    ...trainingCategories.map((category) => `${category.name} progress`),
    ...trainingCategories.flatMap((category) => category.topics.map((topic) => `${category.short}: ${topic[1]}`)),
    ...behaviourAreas.map(([, name]) => `${name} /10`), "Employee superpower", "Manager notes",
  ];
  const rows = data.team.map((person) => [
    person.name, person.role, person.startDate, `${progressFor(person)}%`, categoryIsIncluded(person, "kitchen") ? "Yes" : "No",
    ...trainingCategories.map((category) => categoryIsIncluded(person, category.id) ? `${progressFor(person, category)}%` : "Excluded"),
    ...trainingCategories.flatMap((category) => category.topics.map((topic) => categoryIsIncluded(person, category.id) ? statusDetails[getStatus(person, topic[0])].label : "Excluded")),
    ...behaviourAreas.map(([id]) => person.ratings?.[id] ?? ""), superPowerFor(person), person.notes ?? "",
  ]);
  return `\ufeff${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normaliseBackup(parsed: any): Setup {
  const source = parsed?.product === "Coaching Hospitality" || parsed?.product === "Service Standard" ? parsed.data : parsed;
  if (!source || typeof source.businessName !== "string" || !source.businessName.trim() || typeof source.businessType !== "string" || !Array.isArray(source.team)) throw new Error("Invalid backup");
  const topicIds = new Set(allTopics.map((topic) => topic[0]));
  const behaviourIds = new Set(behaviourAreas.map(([id]) => id));
  const categoryIds = new Set(trainingCategories.map((category) => category.id));
  const team = source.team.map((raw: any) => {
    if (!raw || typeof raw.name !== "string" || !raw.name.trim() || typeof raw.role !== "string" || !raw.role.trim()) throw new Error("Invalid employee");
    const statuses = Object.fromEntries(Object.entries(raw.statuses ?? {}).filter(([topicId, status]) => topicIds.has(topicId as any) && (status === "not-started" || status === "working" || status === "mastered"))) as Record<string, TrainingStatus>;
    const ratings = Object.fromEntries(Object.entries(raw.ratings ?? {}).filter(([id, rating]) => behaviourIds.has(id as any) && typeof rating === "number" && Number.isInteger(rating) && rating >= 1 && rating <= 10)) as Record<string, number>;
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : makeId(),
      name: raw.name.trim(), role: raw.role.trim(), startDate: typeof raw.startDate === "string" ? raw.startDate : "",
      statuses, ratings, notes: typeof raw.notes === "string" ? raw.notes : "",
      excludedCategories: Array.isArray(raw.excludedCategories) ? raw.excludedCategories.filter((id: unknown) => typeof id === "string" && categoryIds.has(id as any)) : [],
    } satisfies Person;
  });
  return {
    businessName: source.businessName.trim(), businessType: source.businessType,
    team, completed: Boolean(source.completed),
    lastBackupAt: typeof source.lastBackupAt === "string" ? source.lastBackupAt : undefined,
  };
}
