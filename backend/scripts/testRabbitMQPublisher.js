import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  connectRabbitMQ,
  closeRabbitMQ,
  getRabbitMQChannel,
} from "../src/config/rabbitmq.js";

const testId = randomUUID();
const exchange = `bidsphere.test.publisher.${testId}`;
const queue = `bidsphere.test.publisher.queue.${testId}`;
const routingKey = `test.${testId}`;

let channel;
let queueCreated = false;
let exchangeCreated = false;

const run = async () => {
  try {
    await connectRabbitMQ();

    channel = getRabbitMQChannel();

    await channel.assertExchange(exchange, "direct", {
      durable: false,
      autoDelete: true,
    });
    exchangeCreated = true;

    await channel.assertQueue(queue, {
      durable: false,
      exclusive: true,
      autoDelete: true,
    });
    queueCreated = true;

    await channel.bindQueue(queue, exchange, routingKey);

    // Test 1: A correctly routed message must reach its queue.
    const successEventId = randomUUID();

    await channel.publish(
      exchange,
      routingKey,
      Buffer.from("routed-test-message"),
      {
        mandatory: true,
        persistent: false,
        messageId: successEventId,
      },
    );

    const delivered = await channel.get(queue, {
      noAck: false,
    });

    assert.ok(delivered, "Expected the message to reach the test queue.");
    assert.equal(delivered.properties.messageId, successEventId);

    channel.ack(delivered);

    console.log("PASS: Correctly routed message received by its queue.");

    // Test 2: An unbound routing key must produce a return event.
    const unroutableEventId = randomUUID();

    const returnedMessagePromise = new Promise((resolve) => {
      channel.once("return", resolve);
    });

    await channel.publish(
      exchange,
      `unbound.${testId}`,
      Buffer.from("unroutable-test-message"),
      {
        mandatory: true,
        persistent: false,
        messageId: unroutableEventId,
      },
    );

    const returnedMessage = await returnedMessagePromise;

    assert.equal(returnedMessage.properties.messageId, unroutableEventId);

    assert.equal(returnedMessage.fields.exchange, exchange);
    assert.equal(returnedMessage.fields.routingKey, `unbound.${testId}`);

    console.log("PASS: Unroutable message returned with its messageId.");

    console.log("All RabbitMQ publisher integration tests passed.");
  } finally {
    if (channel) {
      if (queueCreated) {
        await channel.deleteQueue(queue).catch(() => {});
      }

      if (exchangeCreated) {
        await channel.deleteExchange(exchange).catch(() => {});
      }
    }

    await closeRabbitMQ();
  }
};

run().catch((error) => {
  console.error("RabbitMQ publisher integration test failed:", error);
  process.exitCode = 1;
});
