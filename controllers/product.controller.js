import productModel from "../models/product.model.js";
import { productValidator } from "../validator/product.validator.js"
import { getCloudinaryResponse, uploadMultipleImages } from "../utils/cloudinary.js"

export const createProduct = async (req, res) => {
    try {
        const { title, price, discount, description, category, quantity } = req.body;
        // const productimage = req.file;
        const productimage = req.files;
        const { error } = productValidator(req.body)
        if (error) return res.status(400).json({ error_message: error.details[0].message })
        if (!productimage) return res.status(400).json({ error: "Product image is required" })
        // const imageurl = await getCloudinaryResponse(productimage)
        const imageurls = await uploadMultipleImages(productimage)
        const Product = await productModel.create({
            productimage: imageurls,
            title,
            price,
            discount,
            description,
            category,
            quantity
        });
        res.status(201).json({ message: "Product created successfully", product: Product });
    } catch (err) {
        res.send(err.message);
    }
};

export const getAllProducts = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;       // current page
        const limit = parseInt(req.query.limit) || 8;    // products per page
        const sort = req.query.sort || "atz"; // default sort
        const skip = (page - 1) * limit;                  // how many to skip

        // Total active products
        const total = await productModel.countDocuments({ isActive: { $ne: false } });
        const instock = await productModel.countDocuments({ isActive: { $ne: false }, quantity: { $gt: 0 } });

        // sort products
        let sortOption = {};
        switch (sort) {
            case "atz": sortOption = { title: 1 }; break;         // A-Z
            case "zta": sortOption = { title: -1 }; break;        // Z-A
            case "lth": sortOption = { price: 1 }; break;        // Low to High
            case "htl": sortOption = { price: -1 }; break;       // High to Low
            case "otn": sortOption = { createdAt: 1 }; break;    // Old to New
            case "nto": sortOption = { createdAt: -1 }; break;   // New to Old
        }
        // Paged products
        const products = await productModel.find({ isActive: { $ne: false } }).sort(sortOption)
            .skip(skip).limit(limit);

        res.status(200).json({
            products,
            page,
            totalPages: Math.ceil(total / limit),
            totalProducts: total,
            instockProducts: instock,
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

export const bestSellingProducts = async (req, res) => {
    try {
        const products = await productModel
            .find({ isActive: { $ne: false }, price: { $gt: 300 } })
            .sort({ title: -1, price: -1 }) // Sort by price descending, then title ascending
            .limit(10);
        res.status(200).json(products);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}

export const getAllProductsAdmin = async (req, res) => {
    try {
        const products = await productModel.find().select('-productimage').sort({ createdAt: -1 });
        res.status(200).send(products)
    } catch (error) {
        res.send(error.message)
    }
}

export const getSingleProduct = async (req, res) => {
    try {
        const { productId } = req.params;
        const product = await productModel.findOne({ _id: productId }).populate({
            path: "reviews",
            options: { sort: { createdAt: -1 } } // latest review first
        });
        res.send(product)
    } catch (error) {
        res.send(error.message)
    }
}

export const editProduct = async (req, res) => {
    try {
        const newObj = req.body;
        let product = await productModel.findOne({ _id: newObj._id });
        if (!product) return res.status(404).send("Product not found");

        // Update product fields with newObj values
        Object.keys(newObj).forEach(key => {
            if (key !== "_id") {
                product[key] = newObj[key];
            }
        });
        await product.save();
        res.status(200).send(product);
    } catch (error) {
        res.send(error.message)
    }
}

export const deleteProduct = async (req, res) => {
    try {
        const { productId } = req.params;
        const product = await productModel.findOneAndDelete({ _id: productId });
        res.status(200).send({ message: "Product deleted successfully" });
    } catch (error) {
        res.send(error.message)
    }
}

export const searchProduct = async (req, res) => {
    try {
        const { search } = req.body;
        if (!search || typeof search !== "string" || !search.trim()) {
            return res.status(400).json({ message: "Search term is required" });
        }
        // Use case-insensitive partial match for better search experience
        const products = await productModel.find({
            title: { $regex: search, $options: "i" }
        });
        res.status(200).json(products);
    } catch (error) {
        res.send(error.message)
    }
}
export const productFilter = async (req, res) => {
    const { availablity, priceRange } = req.body;
    try {
        const filter = {};
        if (availablity.instock) {
            filter.quantity = { $gt: 0 };
        }
        if (availablity.outstock) {
            filter.quantity = { $lte: 0 };
        }
        if (priceRange && priceRange.from !== undefined && priceRange.to !== undefined) {
            filter.price = { $gte: priceRange.from, $lte: priceRange.to };
        }
        // console.log(filter);

        const products = await productModel.find(filter);
        res.json(products);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}
export const productCategory = async (req, res) => {
    try {
        const categories = await productModel.distinct("category");
        // const trimmedCategories = categories.filter(c => c == c.trim());
        res.status(200).json(categories);
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
}
export const productCategorypublic = async (req, res) => {
    try {
        const categories = await productModel.distinct("category", { isActive: true });

        // Get one product image for each category
        const categoryData = await Promise.all(categories.map(async (category) => {
            const product = await productModel.findOne(
                { category: category },
                { productimage: 1 }
            );
            return {
                name: category,
                image: product?.productimage[0] || null
            };
        }));

        res.status(200).json(categoryData);
    } catch (error) {
        res.status(500).json({ error: error.message })
    }
}
export const productCategoryArchieve = async (req, res) => {
    const { category } = req.body;

    try {
        const result = await productModel.updateMany(
            { category: category },
            { $set: { isActive: false } }
        );
        res.json({ message: "All products in this category archived.", result });

    } catch (error) {
        res.status(500).json({ error: error.message })
    }
}
export const productCategoryUnArchieve = async (req, res) => {
    const { category } = req.body;
    try {
        const result = await productModel.updateMany(
            { category: category },
            { $set: { isActive: true } }
        );
        res.json({ message: "All products in this category Active.", result });

    } catch (error) {
        res.status(500).json({ error: error.message })
    }
}
export const TrendingProducts = async (req, res) => {
    try {
        let products = await productModel.find().limit(8)
        products = products.sort((a, b) => b.reviewsCount - a.reviewsCount);
        res.status(200).send(products);
    } catch (error) {
        res.status(500).send(error.message);
    }
};
export const PopularProduct = async (req, res) => {
    try {
        const products = await productModel.aggregate([{
            $project: {
                reviews: 1, reviewsCount: { $size: "$reviews" } // naya field create
            }
        },
        { $sort: { reviewsCount: -1 } } // descending sort
        ]).limit(10)
        res.status(200).send(products);
    } catch (error) {
        res.status(500).send(error.message);
    }
};
export const PopularProducts = async (req, res) => {
    try {
        const products = await productModel.aggregate([
            {
                $addFields: {
                    reviewsCount: { $size: { $ifNull: ["$reviews", []] } }
                }
            },
            {
                $sort: {
                    price: -1,
                    reviewsCount: -1
                }
            },
            { $limit: 10 },
            {
                $lookup: {
                    from: "commentproducts",   // review collection
                    localField: "_id",         // product ka id
                    foreignField: "productId", // review me productId
                    as: "reviews"
                }
            }

        ]).sort({ price: -1 });
        res.status(200).send(products);
    } catch (error) {
        console.error("Error fetching popular products:", error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};
export const ProductsByCategory = async (req, res) => {
    try {
        const { category } = req.params;
        const { page, limit, sort } = req.query;
        if (!category) return res.status(400).send("Category is required");
        const products = await productModel.find({ category: category, isActive: { $ne: false } }).limit(10);
        res.status(200).send(products);
    } catch (error) {
        res.status(500).send(error.message);
    }
}