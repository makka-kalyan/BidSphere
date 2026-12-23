import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Search, SlidersHorizontal, Gavel } from "lucide-react";

import { fetchAuctions } from "../features/auctions/auctionSlice.js";
import AuctionCard from "../components/auctions/AuctionCard.jsx";

const categories = [
  "all",
  "electronics",
  "vehicles",
  "fashion",
  "collectibles",
  "art",
  "home",
  "sports",
  "other",
];

function Auctions() {
  const dispatch = useDispatch();

  const { auctions, loading, error } = useSelector((state) => state.auctions);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("newest");
  const [appliedSearch, setAppliedSearch] = useState("");

  useEffect(() => {
    const params = {
      sort,
      limit: 12,
    };

    if (category !== "all") {
      params.category = category;
    }

    if (appliedSearch.trim()) {
      params.search = appliedSearch.trim();
    }

    dispatch(fetchAuctions(params));
  }, [dispatch, category, sort, appliedSearch]);

  const handleSearch = (event) => {
    event.preventDefault();
    setAppliedSearch(search);
  };

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            <Gavel size={16} />
            BidSphere Marketplace
          </div>

          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Explore Auctions
          </h1>

          <p className="mt-3 max-w-2xl text-slate-400">
            Discover unique products, explore active listings and find your next
            great deal.
          </p>
        </div>

        <form
          onSubmit={handleSearch}
          className="mb-6 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              size={19}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search auctions..."
              className="w-full rounded-xl border border-white/10 bg-[#111827] py-3.5 pl-12 pr-4 text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-indigo-500 px-7 py-3.5 font-semibold transition hover:bg-indigo-600"
          >
            Search
          </button>
        </form>

        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`rounded-full px-4 py-2 text-sm capitalize transition ${
                  category === item
                    ? "bg-indigo-500 text-white"
                    : "border border-white/10 bg-white/[0.03] text-slate-400 hover:border-indigo-400/40 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <SlidersHorizontal size={18} className="text-slate-400" />

            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="rounded-xl border border-white/10 bg-[#111827] px-4 py-3 text-sm text-white outline-none focus:border-indigo-400"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="endingSoon">Ending Soon</option>
              <option value="priceLow">Price: Low to High</option>
              <option value="priceHigh">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Available Auctions</h2>
          <span className="text-sm text-slate-500">
            {auctions.length} results
          </span>
        </div>

        {loading ? (
          <div className="py-24 text-center text-slate-400">
            Loading auctions...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-300">
            {error}
          </div>
        ) : auctions.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-20 text-center">
            <Gavel size={42} className="mx-auto text-slate-600" />
            <h3 className="mt-5 text-xl font-semibold">No auctions found</h3>
            <p className="mt-2 text-sm text-slate-400">
              Try another search term or select a different category.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {auctions.map((auction) => (
              <AuctionCard key={auction._id} auction={auction} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

export default Auctions;
