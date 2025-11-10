import Order from "../../models/order.js";
import Branch from "../../models/branch.js";
import { Customer, DeliveryPartner } from "../../models/user.js";

export const createOrder = async (req, reply) => {
  try {
    const { userId } = req.user;
    const { items, branch, totalPrice } = req.body;

    const customerData = await Customer.findById(userId);
    const branchData = await Branch.findById(branch);

    if (!customerData) {
      return reply.status(404).send({ message: "Customer not found" });
    }

    const newOrder = new Order({
      customer: userId,
      items: items.map((item) => ({
        id: item.id,
        item: item.item,
        count: item.count,
      })),
      branch,
      totalPrice,
      deliveryLocation: {
        latitude: customerData.liveLocation.latitude,
        longitude: customerData.liveLocation.longitude,
        address: customerData.address || "No address available",
      },
      pickupLocation: {
        latitude: branchData.location.latitude,
        longitude: branchData.location.longitude,
        address: branchData.address || "No address available",
      },
    });

    let savedOrder = await newOrder.save();

    savedOrder = await savedOrder.populate([{ path: "items.item" }]);

    return reply.status(201).send(savedOrder);
  } catch (error) {
    console.log(error);
    return reply.status(500).send({ message: "Failed to create order", error });
  }
};

export const confirmOrder = async (req, reply) => {
  try {
    const { orderId } = req.params;
    const { userId } = req.user;
    const { deliveryPersonLocation } = req.body;

    const deliveryPerson = await DeliveryPartner.findById(userId);
    if (!deliveryPerson) {
      return reply.status(404).send({ message: "Delivery Person not found" });
    }
    const order = await Order.findById(orderId);
    if (!order) return reply.status(404).send({ message: "Order not found" });

    if (order.status !== "available") {
      return reply.status(400).send({ message: "Order is not available" });
    }

    order.status = "confirmed";

    order.deliveryPartner = userId;
    order.deliveryPersonLocation = {
      latitude: deliveryPersonLocation?.latitude,
      longitude: deliveryPersonLocation?.longitude,
      address: deliveryPersonLocation?.address || "",
    };
    req.server.io.to(orderId).emit("orderConfirmed", order);
    await order.save();

    return reply.send(order);
  } catch (error) {
    console.log(error);
    return reply
      .status(500)
      .send({ message: "Failed to confirm order", error });
  }
};

// export const updateOrderStatus = async (req, reply) => {
//   try {
//     const { orderId } = req.params;
//     const { status, deliveryPersonLocation } = req.body;

//     const { userId } = req.user;

//     const deliveryPerson = await DeliveryPartner.findById(userId);
//     if (!deliveryPerson) {
//       return reply.status(404).send({ message: "Delivery Person not found" });
//     }
//     const order = await Order.findById(orderId);
//     if (!order) return reply.status(404).send({ message: "Order not found" });

//     if (["cancelled", "delivered"].includes(order.status)) {
//       return reply.status(400).send({ message: "Order cannot be updated" });
//     }
//     if (order.deliveryPartner.toString() !== userId) {
//       return reply.status(403).send({ message: "Unauthorized" });
//     }
//     order.status = status;
//     order.deliveryPersonLocation = deliveryPersonLocation;
//     await order.save();

//     req.server.io.to(orderId).emit("LiveTrackingUpdates", order);
//     return reply.send(order);
//   } catch (error) {
//     return reply
//       .status(500)
//       .send({ message: "Failed to update order status", error });
//   }
// };

// export const updateOrderStatus = async (req, reply) => {
//   try {
//     const { orderId } = req.params;
//     const { status, deliveryPersonLocation } = req.body;
//     const { userId } = req.user;

//     const deliveryPerson = await DeliveryPartner.findById(userId);
//     if (!deliveryPerson) {
//       return reply.status(404).send({ message: "Delivery Person not found" });
//     }

//     const order = await Order.findById(orderId);
//     if (!order) return reply.status(404).send({ message: "Order not found" });

//     if (["cancelled", "delivered"].includes(order.status)) {
//       return reply.status(400).send({ message: "Order cannot be updated" });
//     }

//     if (order.deliveryPartner.toString() !== userId) {
//       return reply.status(403).send({ message: "Unauthorized" });
//     }

//     order.status = status;

//     if (deliveryPersonLocation) {
//       order.deliveryPersonLocation = {
//         latitude: deliveryPersonLocation.latitude || 0,
//         longitude: deliveryPersonLocation.longitude || 0,
//         address: deliveryPersonLocation.address || "No location data",
//       };
//     }

//     await order.save();

//     req.server.io.to(orderId).emit("LiveTrackingUpdates", order);
//     return reply.send(order);
//   } catch (error) {
//     return reply
//       .status(500)
//       .send({ message: "Failed to update order status", error });
//   }
// };

export const updateOrderStatus = async (req, reply) => {
  try {
    const { orderId } = req.params;
    const { status, deliveryPersonLocation } = req.body;
    const { userId } = req.user;

    console.log("🟢 updateOrderStatus called →", {
      orderId,
      userId,
      status,
      deliveryPersonLocation,
    });

    // 1️⃣ Check if delivery partner exists
    const deliveryPerson = await DeliveryPartner.findById(userId);
    if (!deliveryPerson) {
      console.log("❌ Delivery Partner not found:", userId);
      return reply.status(404).send({ message: "Delivery Partner not found" });
    }

    // 2️⃣ Fetch order
    const order = await Order.findById(orderId);
    if (!order) {
      console.log("❌ Order not found:", orderId);
      return reply.status(404).send({ message: "Order not found" });
    }

    // 3️⃣ Prevent updates on finalized orders
    if (["cancelled", "delivered"].includes(order.status)) {
      console.log("⚠️ Order cannot be updated:", order.status);
      return reply.status(400).send({ message: "Order cannot be updated" });
    }

    // 4️⃣ Validate delivery partner ownership
    if (!order.deliveryPartner || order.deliveryPartner.toString() !== userId) {
      console.log("🚫 Unauthorized update attempt by:", userId);
      return reply.status(403).send({ message: "Unauthorized" });
    }

    // 5️⃣ Update order status
    order.status = status;

    // 6️⃣ Update location if provided
    if (deliveryPersonLocation) {
      order.deliveryPersonLocation = {
        latitude: deliveryPersonLocation.latitude ?? 0,
        longitude: deliveryPersonLocation.longitude ?? 0,
        address: deliveryPersonLocation.address || "No location data",
      };
    }

    // 7️⃣ Save changes
    await order.save();

    // 8️⃣ Emit socket update
    req.server.io.to(orderId).emit("LiveTrackingUpdates", order);

    console.log("✅ Order status updated successfully:", order.status);

    // 9️⃣ Return updated order
    return reply.send(order);
  } catch (error) {
    console.error("💥 updateOrderStatus error →", error);
    return reply
      .status(500)
      .send({ message: "Failed to update order status", error });
  }
};

export const getOrders = async (req, reply) => {
  try {
    const { status, customerId, deliveryPartnerId, branchId } = req.query;
    let query = {};

    if (status) {
      query.status = status;
    }
    if (customerId) {
      query.customer = customerId;
    }
    if (deliveryPartnerId) {
      query.deliveryPartner = deliveryPartnerId;
      query.branch = branchId;
    }
    const orders = await Order.find(query).populate(
      "customer branch items.item deliveryPartner"
    );
    return reply.send(orders);
  } catch (error) {
    return reply
      .status(500)
      .send({ message: "Failed to retrieve order", error });
  }
};

export const getOrderById = async (req, reply) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findById(orderId).populate(
      "customer branch items.item deliveryPartner"
    );
    if (!order) {
      return reply.status(404).send({ message: "Order not found" });
    }

    return reply.send(order);
  } catch (error) {
    return reply
      .status(500)
      .send({ message: "Failed to retrieve order", error });
  }
};
