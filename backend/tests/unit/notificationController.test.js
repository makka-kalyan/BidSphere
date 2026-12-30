import test, { mock } from "node:test";
import assert from "node:assert/strict";

import Notification from "../../src/models/Notification.js";

import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../../src/modules/notifications/notificationController.js";

const userId = "507f1f77bcf86cd799439011";
const notificationId = "507f1f77bcf86cd799439012";

const createResponse = () => ({
  statusCode: null,
  body: null,

  status(code) {
    this.statusCode = code;
    return this;
  },

  json(body) {
    this.body = body;
    return this;
  },
});

const createRequest = (overrides = {}) => ({
  user: { _id: userId },
  query: {},
  params: {},
  ...overrides,
});

const restoreMocks = (mocks) => {
  for (const item of mocks) {
    item.mock.restore();
  }
};

test("returns paginated notifications for the authenticated user", async () => {
  const notifications = [{ _id: notificationId, title: "New bid" }];

  const query = {
    sortOptions: null,
    skipValue: null,
    limitValue: null,

    sort(options) {
      this.sortOptions = options;
      return this;
    },

    skip(value) {
      this.skipValue = value;
      return this;
    },

    limit(value) {
      this.limitValue = value;
      return this;
    },

    lean: async () => notifications,
  };

  const mocks = [
    mock.method(Notification, "find", () => query),
    mock.method(Notification, "countDocuments", async () => 5),
  ];

  try {
    const req = createRequest({
      query: { page: "2", limit: "2" },
    });

    const res = createResponse();

    await getNotifications(req, res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data.notifications, notifications);

    assert.equal(query.skipValue, 2);
    assert.equal(query.limitValue, 2);
    assert.deepEqual(query.sortOptions, { createdAt: -1 });

    assert.deepEqual(mocks[0].mock.calls[0].arguments[0], { userId });

    assert.deepEqual(res.body.data.pagination, {
      currentPage: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    assert.equal(res.body.data.unreadCount, 5);
  } finally {
    restoreMocks(mocks);
  }
});

test("uses default pagination and limits maximum page size to 50", async () => {
  const query = {
    skip() {
      return this;
    },

    sort() {
      return this;
    },

    limit(value) {
      this.limitValue = value;
      return this;
    },

    lean: async () => [],
  };

  const mocks = [
    mock.method(Notification, "find", () => query),
    mock.method(Notification, "countDocuments", async () => 0),
  ];

  try {
    const res = createResponse();

    await getNotifications(
      createRequest({
        query: { limit: "100" },
      }),
      res,
      assert.fail,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(query.limitValue, 50);
    assert.equal(res.body.data.pagination.currentPage, 1);
    assert.equal(res.body.data.pagination.limit, 50);
    assert.equal(res.body.data.pagination.hasNextPage, false);
    assert.equal(res.body.data.pagination.hasPreviousPage, false);
  } finally {
    restoreMocks(mocks);
  }
});

test("forwards notification listing errors to error middleware", async () => {
  const expectedError = new Error("Database unavailable");

  const mocks = [
    mock.method(Notification, "find", () => {
      throw expectedError;
    }),
  ];

  try {
    let forwardedError;

    await getNotifications(createRequest(), createResponse(), (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, expectedError);
  } finally {
    restoreMocks(mocks);
  }
});

test("returns unread notification count for the authenticated user", async () => {
  const mocks = [mock.method(Notification, "countDocuments", async () => 3)];

  try {
    const res = createResponse();

    await getUnreadCount(createRequest(), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.unreadCount, 3);

    assert.deepEqual(mocks[0].mock.calls[0].arguments[0], {
      userId,
      readAt: null,
    });
  } finally {
    restoreMocks(mocks);
  }
});

test("marks an unread notification as read for its owner", async () => {
  const notification = {
    _id: notificationId,
    userId,
    readAt: new Date(),
  };

  const mocks = [
    mock.method(Notification, "findOneAndUpdate", async () => notification),
  ];

  try {
    const res = createResponse();

    await markNotificationAsRead(
      createRequest({
        params: { id: notificationId },
      }),
      res,
      assert.fail,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.notification, notification);

    assert.deepEqual(mocks[0].mock.calls[0].arguments[0], {
      _id: notificationId,
      userId,
      readAt: null,
    });
  } finally {
    restoreMocks(mocks);
  }
});

test("rejects an invalid notification ID", async () => {
  const res = createResponse();

  await markNotificationAsRead(
    createRequest({
      params: { id: "invalid-id" },
    }),
    res,
    assert.fail,
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test("returns 404 when notification does not belong to the user", async () => {
  const mocks = [
    mock.method(Notification, "findOneAndUpdate", async () => null),
    mock.method(Notification, "exists", async () => null),
  ];

  try {
    const res = createResponse();

    await markNotificationAsRead(
      createRequest({
        params: { id: notificationId },
      }),
      res,
      assert.fail,
    );

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.message, "Notification not found.");
  } finally {
    restoreMocks(mocks);
  }
});

test("returns already-read response for an existing read notification", async () => {
  const mocks = [
    mock.method(Notification, "findOneAndUpdate", async () => null),
    mock.method(Notification, "exists", async () => ({ _id: notificationId })),
  ];

  try {
    const res = createResponse();

    await markNotificationAsRead(
      createRequest({
        params: { id: notificationId },
      }),
      res,
      assert.fail,
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.message, "Notification is already read.");
  } finally {
    restoreMocks(mocks);
  }
});

test("marks all unread notifications as read for the authenticated user", async () => {
  const mocks = [
    mock.method(Notification, "updateMany", async () => ({
      modifiedCount: 4,
    })),
  ];

  try {
    const res = createResponse();

    await markAllNotificationsAsRead(createRequest(), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.modifiedCount, 4);

    assert.deepEqual(mocks[0].mock.calls[0].arguments[0], {
      userId,
      readAt: null,
    });
  } finally {
    restoreMocks(mocks);
  }
});
