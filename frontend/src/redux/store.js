import { configureStore } from "@reduxjs/toolkit";

import authReducer from "../features/auth/authSlice.js";
import auctionReducer from "../features/auctions/auctionSlice.js";

const store = configureStore({
  reducer: {
    auth: authReducer,
    auctions: auctionReducer,
  },
  devTools: import.meta.env.DEV,
});

export default store;
