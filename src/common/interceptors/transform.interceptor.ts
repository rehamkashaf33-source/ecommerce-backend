import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Response<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<Response<T>> {
    const http = context.switchToHttp();
    const response = http.getResponse();

    return next.handle().pipe(
      map((data) => {

        if (data && typeof data === 'object' && 'message' in data && 'data' in data) {
          return {
            success: true,
            statusCode: response.statusCode,
            message: data.message,
            data: data.data,
          };
        }
        return {
          success: true,
          statusCode: response.statusCode,
          message: 'Operation completed successfully',
          data: data ?? null,
        };
      }),
    );
  }
}
