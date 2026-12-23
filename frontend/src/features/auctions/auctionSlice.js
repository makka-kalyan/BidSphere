import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import auctionService from "../../services/auctionService.js";

export const fetchAuctions = createAsyncThunk(
  "auctions/fetchAll",
  async (params = {}, { rejectWithValue }) => {
    try {
      return await auctionService.getAuctions(params);
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch auctions.",
      );
    }
  },
);

export const fetchMyAuctions = createAsyncThunk(
  "auctions/fetchMyAuctions",
  async (params = {}, { rejectWithValue }) => {
    try {
      return await auctionService.getMyAuctions(params);
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch your auctions.",
      );
    }
  },
);

export const fetchAuctionById = createAsyncThunk(
  "auctions/fetchById",
  async (auctionId, { rejectWithValue }) => {
    try {
      return await auctionService.getAuctionById(auctionId);
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch auction.",
      );
    }
  },
);

export const createAuction = createAsyncThunk(
  "auctions/create",
  async (auctionData, { rejectWithValue }) => {
    try {
      return await auctionService.createAuction(auctionData);
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to create auction.",
      );
    }
  },
);

const auctionSlice = createSlice({
  name: "auctions",

  initialState: {
    auctions: [],
    myAuctions: [],
    selectedAuction: null,
    pagination: null,
    myAuctionsPagination: null,
    loading: false,
    myAuctionsLoading: false,
    detailsLoading: false,
    createLoading: false,
    error: null,
    myAuctionsError: null,
    createError: null,
  },

  reducers: {
    clearSelectedAuction: (state) => {
      state.selectedAuction = null;
    },

    clearAuctionError: (state) => {
      state.error = null;
      state.myAuctionsError = null;
      state.createError = null;
    },

    clearCreateError: (state) => {
      state.createError = null;
    },
  },

  extraReducers: (builder) => {
    builder
      // Fetch all auctions
      .addCase(fetchAuctions.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAuctions.fulfilled, (state, action) => {
        state.loading = false;
        state.auctions = action.payload.data.auctions;
        state.pagination = action.payload.data.pagination;
      })
      .addCase(fetchAuctions.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      // Fetch my auctions
      .addCase(fetchMyAuctions.pending, (state) => {
        state.myAuctionsLoading = true;
        state.myAuctionsError = null;
      })
      .addCase(fetchMyAuctions.fulfilled, (state, action) => {
        state.myAuctionsLoading = false;
        state.myAuctions = action.payload.data.auctions;
        state.myAuctionsPagination = action.payload.data.pagination;
      })
      .addCase(fetchMyAuctions.rejected, (state, action) => {
        state.myAuctionsLoading = false;
        state.myAuctionsError = action.payload;
      })

      // Fetch auction details
      .addCase(fetchAuctionById.pending, (state) => {
        state.detailsLoading = true;
        state.error = null;
        state.selectedAuction = null;
      })
      .addCase(fetchAuctionById.fulfilled, (state, action) => {
        state.detailsLoading = false;
        state.selectedAuction = action.payload.data.auction;
      })
      .addCase(fetchAuctionById.rejected, (state, action) => {
        state.detailsLoading = false;
        state.error = action.payload;
      })

      // Create auction
      .addCase(createAuction.pending, (state) => {
        state.createLoading = true;
        state.createError = null;
      })
      .addCase(createAuction.fulfilled, (state, action) => {
        state.createLoading = false;

        const newAuction = action.payload.data.auction;

        if (newAuction) {
          state.auctions.unshift(newAuction);
          state.myAuctions.unshift(newAuction);
        }
      })
      .addCase(createAuction.rejected, (state, action) => {
        state.createLoading = false;
        state.createError = action.payload;
      });
  },
});

export const { clearSelectedAuction, clearAuctionError, clearCreateError } =
  auctionSlice.actions;

export default auctionSlice.reducer;
