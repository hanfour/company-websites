import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import type { Handbook } from '@repo/storage';
import { getStorage } from '@/lib/storage';
import { requireAdmin } from '@/lib/auth-helper';

const storage = getStorage();
import bcrypt from 'bcrypt';

// 獲取所有手冊 (後台,含停用)
export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {

    const searchParams = request.nextUrl.searchParams;
    const projectId = searchParams.get('projectId') || undefined;
    const search = searchParams.get('search') || undefined;

    const where: Prisma.HandbookWhereInput = {};

    // 專案篩選
    if (projectId && projectId !== 'all') {
      where.projectId = projectId;
    }

    // 搜尋功能
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { project: { title: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const handbooks = await storage.handbook.findMany({
      where: where as Partial<Handbook>,
      orderBy: { order: 'asc' }
    });

    // 手動查詢關聯數據並遮罩密碼
    const handbooksWithDetails = await Promise.all(
      handbooks.map(async (handbook) => {
        // 查詢關聯的專案
        let projectData = null;
        if (handbook.projectId) {
          const project = await storage.project.findUnique(handbook.projectId);
          if (project) {
            projectData = { id: project.id, title: project.title };
          }
        }

        // 計算檔案數量
        const files = await storage.handbookFile.findMany({
          where: { handbookId: handbook.id }
        });

        return {
          ...handbook,
          password: '****',
          project: projectData,
          _count: { files: files.length }
        };
      })
    );

    return NextResponse.json({ handbooks: handbooksWithDetails });
  } catch (error) {
    console.error('獲取手冊列表失敗:', error);
    return NextResponse.json(
      { error: '獲取手冊列表失敗' },
      { status: 500 }
    );
  }
}

// 新增手冊
export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {

    const data = await request.json();

    // 驗證必填欄位
    if (!data.title || !data.coverImageUrl || !data.password) {
      return NextResponse.json(
        { error: '標題、封面圖片、密碼為必填欄位' },
        { status: 400 }
      );
    }

    // 驗證密碼長度
    if (data.password.length < 6 || data.password.length > 8) {
      return NextResponse.json(
        { error: '密碼長度必須為 6-8 位' },
        { status: 400 }
      );
    }

    // 加密密碼
    const hashedPassword = await bcrypt.hash(data.password, 10);

    // 建立手冊
    const handbook = await storage.handbook.create({
      title: data.title,
      coverImageUrl: data.coverImageUrl,
      password: hashedPassword,
      description: data.description,
      order: data.order || 0,
      isActive: data.isActive !== undefined ? data.isActive : true,
      projectId: data.projectId || null
    });

    // 手動查詢關聯的 project 數據
    let projectData = null;
    if (handbook.projectId) {
      const project = await storage.project.findUnique(handbook.projectId);
      if (project) {
        projectData = { id: project.id, title: project.title };
      }
    }

    return NextResponse.json({
      handbook: {
        ...handbook,
        project: projectData
      }
    });
  } catch (error) {
    console.error('新增手冊失敗:', error);
    return NextResponse.json(
      { error: '新增手冊失敗' },
      { status: 500 }
    );
  }
}
