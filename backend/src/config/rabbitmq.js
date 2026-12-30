import amqp from "amqp-connection-manager";

let rabbitmqConnection = null;
let rabbitmqChannel = null;

export const connectRabbitMQ = async () => {
  if (rabbitmqChannel) {
    return rabbitmqChannel;
  }

  const host = process.env.RABBITMQ_HOST || "127.0.0.1";
  const port = process.env.RABBITMQ_PORT || "5672";
  const username = process.env.RABBITMQ_DEFAULT_USER;
  const password = process.env.RABBITMQ_DEFAULT_PASS;
  const vhost = process.env.RABBITMQ_VHOST || "/";

  if (!username || !password) {
    throw new Error(
      "RabbitMQ credentials are missing. Configure RABBITMQ_DEFAULT_USER and RABBITMQ_DEFAULT_PASS.",
    );
  }

  const encodedUsername = encodeURIComponent(username);
  const encodedPassword = encodeURIComponent(password);
  const encodedVhost = encodeURIComponent(vhost);

  const rabbitmqUrl =
    `amqp://${encodedUsername}:${encodedPassword}@${host}:${port}` +
    `/${encodedVhost}`;

  rabbitmqConnection = amqp.connect([rabbitmqUrl], {
    heartbeatIntervalInSeconds: 30,
    reconnectTimeInSeconds: 5,
  });

  rabbitmqConnection.on("connect", () => {
    console.log("RabbitMQ connected successfully.");
  });

  rabbitmqConnection.on("disconnect", ({ err }) => {
    console.error("RabbitMQ disconnected:", err?.message || "Unknown error");
  });

  rabbitmqChannel = rabbitmqConnection.createChannel({
    json: false,
    confirm: true,
  });

  rabbitmqChannel.on("error", (error) => {
    console.error("RabbitMQ channel error:", error.message);
  });

  try {
    await rabbitmqChannel.addSetup((channel) => {
      channel.on("return", (message) => {
        rabbitmqChannel?.emit("return", message);
      });
    });

    await rabbitmqChannel.waitForConnect();

    console.log("RabbitMQ confirm channel is ready.");

    return rabbitmqChannel;
  } catch (error) {
    rabbitmqChannel = null;

    await rabbitmqConnection.close().catch(() => {});
    rabbitmqConnection = null;

    throw error;
  }
};

export const getRabbitMQChannel = () => {
  if (!rabbitmqChannel) {
    throw new Error("RabbitMQ is not connected. Call connectRabbitMQ() first.");
  }

  return rabbitmqChannel;
};

export const closeRabbitMQ = async () => {
  if (rabbitmqChannel) {
    await rabbitmqChannel.close();
    rabbitmqChannel = null;
  }

  if (rabbitmqConnection) {
    await rabbitmqConnection.close();
    rabbitmqConnection = null;
  }

  console.log("RabbitMQ connection closed.");
};
