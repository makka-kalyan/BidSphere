import { useEffect, useState } from "react";
import { Gavel, ShieldCheck, Zap, RefreshCw, Server } from "lucide-react";

import api from "./services/api";

function App() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const checkBackend = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/health");
      setHealth(response.data);
    } catch (err) {
      setHealth(null);
      setError(
        err.response?.data?.message || "Unable to connect to BidSphere backend",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkBackend();
  }, []);

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <nav className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500 p-2">
              <Gavel size={24} />
            </div>

            <span className="text-2xl font-bold tracking-tight">
              Bid<span className="text-indigo-400">Sphere</span>
            </span>
          </div>

          <span className="rounded-full border border-indigo-400/30 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            Development Environment
          </span>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            <Zap size={16} />
            Real-Time Auction Infrastructure
          </div>

          <h1 className="text-5xl font-bold leading-tight md:text-7xl">
            Every bid.
            <br />
            Every second.
            <br />
            <span className="text-indigo-400">Every opportunity.</span>
          </h1>

          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-400">
            A scalable real-time auction platform built with modern distributed
            systems, live bidding infrastructure and secure transactions.
          </p>
        </div>

        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "Real-Time Bidding",
              description: "Instant bid synchronization.",
            },
            {
              icon: ShieldCheck,
              title: "Secure Transactions",
              description: "Reliable auction and payment processing.",
            },
            {
              icon: Server,
              title: "Scalable Architecture",
              description: "Built for concurrent users.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-7"
            >
              <item.icon size={28} className="text-indigo-400" />

              <h2 className="mt-5 text-xl font-semibold">{item.title}</h2>

              <p className="mt-2 text-sm leading-6 text-slate-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-7">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold">Backend Connection</h2>

              <p className="mt-2 text-sm text-slate-400">
                API health verification
              </p>
            </div>

            <button
              onClick={checkBackend}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-medium transition hover:bg-indigo-600 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Check Connection
            </button>
          </div>

          <div className="mt-6 border-t border-white/10 pt-6">
            {loading ? (
              <p className="text-slate-400">Checking backend...</p>
            ) : health?.success ? (
              <div>
                <p className="font-medium text-emerald-400">
                  ● Backend Connected
                </p>

                <p className="mt-2 text-sm text-slate-400">
                  Database: {health.data.database}
                </p>
              </div>
            ) : (
              <div>
                <p className="font-medium text-red-400">● Connection Failed</p>

                <p className="mt-2 text-sm text-slate-400">{error}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-7 text-center text-sm text-slate-500">
        BidSphere © 2026 · Built for scalable real-time auctions
      </footer>
    </main>
  );
}

export default App;
