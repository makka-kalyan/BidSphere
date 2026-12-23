import { Link } from "react-router-dom";
import { ArrowLeft, Gavel, ShieldCheck, Zap } from "lucide-react";

import LoginForm from "../components/auth/LoginForm.jsx";

function Login() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080d18] px-5 py-12 text-white">
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-purple-500/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-6xl">
        <Link
          to="/"
          className="mb-10 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to home
        </Link>

        <div className="grid items-center gap-14 lg:grid-cols-2">
          <section className="hidden lg:block">
            <div className="mb-8 flex items-center gap-3">
              <div className="rounded-xl bg-indigo-500 p-3">
                <Gavel size={27} />
              </div>

              <span className="text-3xl font-bold tracking-tight">
                Bid<span className="text-indigo-400">Sphere</span>
              </span>
            </div>

            <h1 className="max-w-xl text-5xl font-bold leading-tight">
              Discover auctions.
              <br />
              <span className="text-indigo-400">Make your move.</span>
            </h1>

            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-400">
              Join a real-time auction platform where every bid counts. Discover
              products, compete with confidence and win opportunities.
            </p>

            <div className="mt-10 space-y-5">
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                  <Zap size={22} />
                </div>

                <div>
                  <h3 className="font-semibold">Live bidding experience</h3>
                  <p className="text-sm text-slate-400">
                    Follow auction activity in real time.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                  <ShieldCheck size={22} />
                </div>

                <div>
                  <h3 className="font-semibold">Secure authentication</h3>
                  <p className="text-sm text-slate-400">
                    Your account is protected with secure authentication.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="flex justify-center">
            <LoginForm />
          </section>
        </div>

        <footer className="mt-16 text-center text-xs text-slate-600">
          BidSphere (c) 2026. All rights reserved.
        </footer>
      </div>
    </main>
  );
}

export default Login;
