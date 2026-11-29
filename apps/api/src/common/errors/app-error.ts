import { HttpException, HttpStatus } from '@nestjs/common';

export class AppError extends HttpException {
  constructor(
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    errorCode?: string,
  ) {
    super(
      {
        statusCode: status,
        error: errorCode ?? 'Bad Request',
        message,
      },
      status,
    );
  }
}

export const badRequest = (message: string, code?: string) =>
  new AppError(message, HttpStatus.BAD_REQUEST, code);

export const unauthorized = (message = 'Thiếu hoặc sai token xác thực', code?: string) =>
  new AppError(message, HttpStatus.UNAUTHORIZED, code);

export const forbidden = (message = 'Không có quyền thực hiện', code?: string) =>
  new AppError(message, HttpStatus.FORBIDDEN, code);

export const notFound = (message = 'Không tìm thấy dữ liệu', code?: string) =>
  new AppError(message, HttpStatus.NOT_FOUND, code);

export const conflict = (message: string, code?: string) =>
  new AppError(message, HttpStatus.CONFLICT, code);

export const gone = (message: string, code?: string) =>
  new AppError(message, HttpStatus.GONE, code);
