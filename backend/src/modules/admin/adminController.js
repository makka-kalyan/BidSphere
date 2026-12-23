import mongoose from "mongoose";
import User from "../../models/User.js";

const promoteToSeller = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        success: false,
        message: "Admin accounts cannot be promoted to seller.",
      });
    }

    if (user.role === "seller") {
      return res.status(409).json({
        success: false,
        message: "This user is already a seller.",
      });
    }

    user.role = "seller";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "User successfully approved as a seller.",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export { promoteToSeller };
