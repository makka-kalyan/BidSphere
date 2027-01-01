import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Package, ShieldCheck } from "lucide-react";

function CreateAuction() {
  const { user } = useSelector((state) => state.auth);
  const isAdmin = user?.role === "admin";
  const isSeller = user?.role === "seller";

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white sm:px-8">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/auctions"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to Auctions
        </Link>

        <section className="rounded-2xl border border-white/10 bg-[#111827] p-8">
          <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <ShieldCheck size={24} />
          </div>

          <h1 className="text-3xl font-bold tracking-tight">
            Approved Inventory Required
          </h1>

          <p className="mt-4 text-sm leading-7 text-slate-400">
            Direct auction creation has been disabled to protect marketplace
            integrity. Every genuine BidSphere auction must originate from
            verified seller inventory that has passed admin review and approval.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {(isSeller || isAdmin) && (
              <Link
                to="/seller/inventory"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-600"
              >
                <Package size={18} />
                Submit Seller Inventory
              </Link>
            )}

            {isAdmin && (
              <Link
                to="/admin/inventory"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-5 py-3 text-sm font-semibold text-amber-300 transition hover:bg-amber-400/20"
              >
                <ClipboardCheck size={18} />
                Review Pending Inventory
              </Link>
            )}

            <Link
              to="/auctions"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5"
            >
              Browse Active Auctions
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

export default CreateAuction;
