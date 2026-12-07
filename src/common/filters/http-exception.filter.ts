import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface MongoErrorLike {
  code?: number;
  keyValue?: Record<string, unknown>;
  name?: string;
  message?: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (
        exceptionResponse &&
        typeof exceptionResponse === 'object'
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (
          typeof resObj.message === 'string' ||
          Array.isArray(resObj.message)
        ) {
          message = resObj.message as string | string[];
        } else {
          message = exception.message;
        }
        if (typeof resObj.error === 'string') {
          error = resObj.error;
        } else {
          error = exception.name;
        }
      }
    } else if (exception && typeof exception === 'object') {
      const mongoErr = exception as MongoErrorLike;

      if (mongoErr.code === 11000) {
        status = HttpStatus.CONFLICT;
        error = 'Conflict';
        const fields = mongoErr.keyValue
          ? Object.keys(mongoErr.keyValue).join(', ')
          : 'field';
        message = `Duplicate value for ${fields}`;
      } else if (
        mongoErr.name === 'ValidationError' ||
        mongoErr.name === 'CastError'
      ) {
        status = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = mongoErr.message || 'Invalid database input';
      } else if (exception instanceof Error) {
        message = exception.message;
      }
    }

    if (status >= 500) {
      this.logger.error(
        `[${request.method}] ${request.url} - ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
