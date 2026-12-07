import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty({ message: 'First name is required' })
  firstName: string;

  @IsString()
  @IsNotEmpty({ message: 'Last name is required' })
  lastName: string;

  @IsEmail({}, { message: 'Please provide a valid employee email' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone: string;

  @IsString()
  @IsNotEmpty({ message: 'Department is required' })
  department: string;

  @IsString()
  @IsNotEmpty({ message: 'Designation is required' })
  designation: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Salary must be a valid number' })
  @Min(0, { message: 'Salary cannot be negative' })
  salary: number;

  @IsDateString({}, { message: 'Joining date must be a valid ISO date string' })
  joiningDate: string;

  @IsOptional()
  @IsEnum(['active', 'inactive'], {
    message: 'Status must be either active or inactive',
  })
  status?: 'active' | 'inactive';
}
