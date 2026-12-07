import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  @ApiProperty({ example: 'Alice', description: 'Employee first name' })
  @IsString()
  @IsNotEmpty({ message: 'First name is required' })
  firstName: string;

  @ApiProperty({ example: 'Smith', description: 'Employee last name' })
  @IsString()
  @IsNotEmpty({ message: 'Last name is required' })
  lastName: string;

  @ApiProperty({
    example: 'alice.smith@company.com',
    description: 'Employee email (unique per account)',
  })
  @IsEmail({}, { message: 'Please provide a valid employee email' })
  email: string;

  @ApiProperty({ example: '+1-555-0199', description: 'Contact phone number' })
  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone: string;

  @ApiProperty({ example: 'Engineering', description: 'Department name' })
  @IsString()
  @IsNotEmpty({ message: 'Department is required' })
  department: string;

  @ApiProperty({
    example: 'Software Engineer',
    description: 'Job title / designation',
  })
  @IsString()
  @IsNotEmpty({ message: 'Designation is required' })
  designation: string;

  @ApiProperty({ example: 85000, minimum: 0, description: 'Annual salary' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Salary must be a valid number' })
  @Min(0, { message: 'Salary cannot be negative' })
  salary: number;

  @ApiProperty({
    example: '2024-01-15',
    description: 'Joining date in ISO format',
  })
  @IsDateString({}, { message: 'Joining date must be a valid ISO date string' })
  joiningDate: string;

  @ApiPropertyOptional({
    enum: ['active', 'inactive'],
    default: 'active',
    description: 'Employment status',
  })
  @IsOptional()
  @IsEnum(['active', 'inactive'], {
    message: 'Status must be either active or inactive',
  })
  status?: 'active' | 'inactive';
}
