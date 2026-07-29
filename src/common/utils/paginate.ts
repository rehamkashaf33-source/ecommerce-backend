import { Model, FilterQuery, PopulateOptions } from 'mongoose';
import { PaginationDto } from '../dto/pagination.dto';

export interface PaginatedResult<T> {
  items: T[];
  meta: {
    totalItems: number;
    itemCount: number;
    itemsPerPage: number;
    totalPages: number;
    currentPage: number;
  };
}

export async function paginate<T>(
  model: Model<T>,
  filter: FilterQuery<T>,
  pagination: PaginationDto,
  populate?: PopulateOptions | PopulateOptions[] | string,
): Promise<PaginatedResult<T>> {
  const { page = 1, limit = 10, sortBy = 'createdAt', order = 'desc' } = pagination;
  const skip = (page - 1) * limit;

  const sort: Record<string, 1 | -1> = { [sortBy]: order === 'asc' ? 1 : -1 };

  let query = model.find(filter).sort(sort).skip(skip).limit(limit);
  if (populate) {
    query = query.populate(populate as any);
  }

  const [items, totalItems] = await Promise.all([
    query.exec(),
    model.countDocuments(filter).exec(),
  ]);

  return {
    items,
    meta: {
      totalItems,
      itemCount: items.length,
      itemsPerPage: limit,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
    },
  };
}
