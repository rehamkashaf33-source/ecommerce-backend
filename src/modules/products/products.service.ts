import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { S3Service } from '../uploads/s3.service';
import { paginate } from '../../common/utils/paginate';
import slugify from '../../common/utils/slugify';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    private s3Service: S3Service,
  ) {}

  async create(dto: CreateProductDto, files?: Express.Multer.File[]): Promise<ProductDocument> {
    const slug = slugify(dto.name);

    const [slugExists, skuExists] = await Promise.all([
      this.productModel.findOne({ slug }),
      this.productModel.findOne({ sku: dto.sku }),
    ]);
    if (slugExists) throw new BadRequestException('A product with the same name already exists');
    if (skuExists) throw new BadRequestException('A product with the same SKU already exists');

    let images: { url: string; key: string }[] = [];
    if (files && files.length) {
      images = await this.s3Service.uploadMultiple(files, 'products');
    }

    const product = new this.productModel({ ...dto, slug, images });
    return product.save();
  }

  async findAll(query: QueryProductDto) {
    const filter: FilterQuery<ProductDocument> = { isActive: true };

    if (query.search) {
      filter.$text = { $search: query.search };
    }
    if (query.category) {
      filter.category = new Types.ObjectId(query.category);
    }
    if (query.minPrice || query.maxPrice) {
      filter.price = {};
      if (query.minPrice) filter.price.$gte = query.minPrice;
      if (query.maxPrice) filter.price.$lte = query.maxPrice;
    }
    if (query.isFeatured !== undefined) {
      filter.isFeatured = query.isFeatured;
    }
    if (query.tag) {
      filter.tags = query.tag;
    }

    return paginate(this.productModel, filter, query, { path: 'category', select: 'name slug' });
  }

  async findAllForAdmin(query: QueryProductDto) {
    const filter: FilterQuery<ProductDocument> = {};
    if (query.search) filter.$text = { $search: query.search };
    if (query.category) filter.category = new Types.ObjectId(query.category);
    return paginate(this.productModel, filter, query, { path: 'category', select: 'name slug' });
  }

  async findById(id: string): Promise<ProductDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Product not found');
    const product = await this.productModel.findById(id).populate('category', 'name slug').exec();
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findBySlug(slug: string): Promise<ProductDocument> {
    const product = await this.productModel.findOne({ slug }).populate('category', 'name slug').exec();
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findByIds(ids: string[]): Promise<ProductDocument[]> {
    return this.productModel.find({ _id: { $in: ids } }).exec();
  }

  async update(id: string, dto: UpdateProductDto, files?: Express.Multer.File[]): Promise<ProductDocument> {
    const product = await this.findById(id);

    if (dto.name && dto.name !== product.name) {
      const slug = slugify(dto.name);
      const existing = await this.productModel.findOne({ slug, _id: { $ne: id } });
      if (existing) throw new BadRequestException('A product with the same name already exists');
      product.slug = slug;
    }

    if (dto.sku && dto.sku !== product.sku) {
      const existing = await this.productModel.findOne({ sku: dto.sku, _id: { $ne: id } });
      if (existing) throw new BadRequestException('A product with the same SKU already exists');
    }

    if (files && files.length) {
      const uploaded = await this.s3Service.uploadMultiple(files, 'products');
      product.images.push(...uploaded);
    }

    Object.assign(product, dto);
    return product.save();
  }

  async removeImage(productId: string, imageKey: string): Promise<ProductDocument> {
    const product = await this.findById(productId);
    product.images = product.images.filter((img) => img.key !== imageKey);
    await this.s3Service.deleteFile(imageKey);
    return product.save();
  }

  async remove(id: string): Promise<void> {
    const product = await this.findById(id);
    if (product.images.length) {
      await this.s3Service.deleteMultiple(product.images.map((i) => i.key));
    }
    await this.productModel.findByIdAndDelete(id).exec();
  }

  async updateStock(id: string, stock: number): Promise<ProductDocument> {
    const product = await this.productModel.findByIdAndUpdate(id, { stock }, { new: true }).exec();
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async decreaseStock(id: string, quantity: number, variantId?: string): Promise<void> {
    const product = await this.findById(id);

    if (variantId) {
      const variant = product.variants.find((v: any) => v._id.toString() === variantId);
      if (!variant) throw new NotFoundException('Product variant not found');
      if (variant.stock < quantity) {
        throw new BadRequestException(`Insufficient stock available for ${product.name} (${variant.value})`);
      }
      variant.stock -= quantity;
    } else {
      if (product.stock < quantity) {
        throw new BadRequestException(`Insufficient stock available for ${product.name}`);
      }
      product.stock -= quantity;
    }

    product.soldCount += quantity;
    await product.save();
  }

  async restoreStock(id: string, quantity: number, variantId?: string): Promise<void> {
    const product = await this.findById(id);
    if (variantId) {
      const variant = product.variants.find((v: any) => v._id.toString() === variantId);
      if (variant) variant.stock += quantity;
    } else {
      product.stock += quantity;
    }
    product.soldCount = Math.max(0, product.soldCount - quantity);
    await product.save();
  }

  async updateRating(id: string, averageRating: number, reviewsCount: number): Promise<void> {
    await this.productModel.findByIdAndUpdate(id, { averageRating, reviewsCount }).exec();
  }

  async countAll(): Promise<number> {
    return this.productModel.countDocuments().exec();
  }

  async countLowStock(threshold = 5): Promise<number> {
    return this.productModel.countDocuments({ stock: { $lte: threshold } }).exec();
  }
}