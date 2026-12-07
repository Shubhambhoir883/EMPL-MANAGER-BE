import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { QueryEmployeeDto } from './dto/query-employee.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { Employee, EmployeeDocument } from './employee.schema.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class EmployeesService {
  constructor(
    @InjectModel(Employee.name)
    private readonly employeeModel: Model<EmployeeDocument>,
  ) {}

  async create(
    userId: string,
    createDto: CreateEmployeeDto,
  ): Promise<EmployeeDocument> {
    const ownerId = new Types.ObjectId(userId);
    const normalizedEmail = createDto.email.trim().toLowerCase();

    const existing = await this.employeeModel
      .findOne({ owner: ownerId, email: normalizedEmail })
      .exec();

    if (existing) {
      throw new ConflictException(
        'An employee with this email already exists in your account',
      );
    }

    const employee = new this.employeeModel({
      firstName: createDto.firstName,
      lastName: createDto.lastName,
      email: normalizedEmail,
      phone: createDto.phone,
      department: createDto.department,
      designation: createDto.designation,
      salary: createDto.salary,
      joiningDate: createDto.joiningDate,
      status: createDto.status ?? 'active',
      owner: ownerId,
    });

    return employee.save();
  }

  async findAll(userId: string, query: QueryEmployeeDto = {}) {
    const ownerId = new Types.ObjectId(userId);
    const filter: Record<string, unknown> = { owner: ownerId };

    if (query.department?.trim()) {
      filter.department = {
        $regex: new RegExp(`^${escapeRegex(query.department.trim())}$`, 'i'),
      };
    }

    if (query.status) {
      filter.status = query.status;
    }

    if (query.search?.trim()) {
      const searchPattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [
        { firstName: searchPattern },
        { lastName: searchPattern },
        { email: searchPattern },
        { designation: searchPattern },
      ];
    }

    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 10;
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.employeeModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.employeeModel.countDocuments(filter).exec(),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(userId: string, id: string): Promise<EmployeeDocument> {
    const employee = await this.employeeModel
      .findOne({
        _id: new Types.ObjectId(id),
        owner: new Types.ObjectId(userId),
      })
      .exec();

    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    return employee;
  }

  async update(
    userId: string,
    id: string,
    updateDto: UpdateEmployeeDto,
  ): Promise<EmployeeDocument> {
    const ownerId = new Types.ObjectId(userId);
    const employeeId = new Types.ObjectId(id);

    if (updateDto.email) {
      const normalizedEmail = updateDto.email.trim().toLowerCase();
      const duplicate = await this.employeeModel
        .findOne({
          _id: { $ne: employeeId },
          owner: ownerId,
          email: normalizedEmail,
        })
        .exec();

      if (duplicate) {
        throw new ConflictException(
          'An employee with this email already exists in your account',
        );
      }
    }

    const updatePayload: Record<string, unknown> = {};
    if (updateDto.firstName !== undefined) updatePayload.firstName = updateDto.firstName;
    if (updateDto.lastName !== undefined) updatePayload.lastName = updateDto.lastName;
    if (updateDto.email !== undefined) updatePayload.email = updateDto.email.trim().toLowerCase();
    if (updateDto.phone !== undefined) updatePayload.phone = updateDto.phone;
    if (updateDto.department !== undefined) updatePayload.department = updateDto.department;
    if (updateDto.designation !== undefined) updatePayload.designation = updateDto.designation;
    if (updateDto.salary !== undefined) updatePayload.salary = updateDto.salary;
    if (updateDto.joiningDate !== undefined) updatePayload.joiningDate = updateDto.joiningDate;
    if (updateDto.status !== undefined) updatePayload.status = updateDto.status;

    const updated = await this.employeeModel
      .findOneAndUpdate(
        { _id: employeeId, owner: ownerId },
        { $set: updatePayload },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    return updated;
  }

  async remove(userId: string, id: string): Promise<{ message: string }> {
    const deleted = await this.employeeModel
      .findOneAndDelete({
        _id: new Types.ObjectId(id),
        owner: new Types.ObjectId(userId),
      })
      .exec();

    if (!deleted) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    return { message: 'Employee deleted successfully' };
  }
}
