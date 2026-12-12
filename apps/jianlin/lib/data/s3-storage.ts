import { GetObjectCommand, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createS3Client, getBucketName, getProjectPrefix } from '@repo/upload-service';

/**
 * S3 数据存储服务
 * 用于存储 JSON 数据文件（公司资料、案例、租售物件、联系表单等）
 */

// 延遲建立 S3 客戶端：模組載入時不讀環境變數，
// 避免缺少 AWS 設定時整個應用在載入階段就失敗（Cloudflare Workers 會在啟動時載入所有路由）
type S3Context = {
  s3Client: ReturnType<typeof createS3Client>;
  bucket: string;
  prefix: string; // e.g., "jianlin/"
};

let s3Context: S3Context | null = null;

function getS3Context(): S3Context {
  if (!s3Context) {
    s3Context = {
      s3Client: createS3Client(),
      bucket: getBucketName(),
      prefix: getProjectPrefix(),
    };
  }
  return s3Context;
}

/**
 * 从 S3 读取 JSON 文件
 */
export async function readJSON<T>(key: string): Promise<T | null> {
  try {
    const { s3Client, bucket, prefix } = getS3Context();
    const fullKey = `${prefix}data/${key}`;
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: fullKey,
    });

    const response = await s3Client.send(command);
    const content = await response.Body?.transformToString();

    if (!content) {
      return null;
    }

    return JSON.parse(content) as T;
  } catch (error: any) {
    // 如果文件不存在，返回 null（首次使用时）
    if (error.name === 'NoSuchKey') {
      return null;
    }
    console.error(`Error reading S3 JSON ${key}:`, error);
    throw error;
  }
}

/**
 * 写入 JSON 文件到 S3
 */
export async function writeJSON<T>(key: string, data: T): Promise<boolean> {
  try {
    const { s3Client, bucket, prefix } = getS3Context();
    const fullKey = `${prefix}data/${key}`;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: fullKey,
      Body: JSON.stringify(data, null, 2),
      ContentType: 'application/json',
    });

    await s3Client.send(command);
    return true;
  } catch (error) {
    console.error(`Error writing S3 JSON ${key}:`, error);
    return false;
  }
}

/**
 * 删除 S3 文件
 */
export async function deleteJSON(key: string): Promise<boolean> {
  try {
    const { s3Client, bucket, prefix } = getS3Context();
    const fullKey = `${prefix}data/${key}`;
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: fullKey,
    });

    await s3Client.send(command);
    return true;
  } catch (error) {
    console.error(`Error deleting S3 JSON ${key}:`, error);
    return false;
  }
}

/**
 * 列出指定前缀下的所有文件
 */
export async function listJSON(keyPrefix: string = ''): Promise<string[]> {
  try {
    const { s3Client, bucket, prefix } = getS3Context();
    const fullPrefix = `${prefix}data/${keyPrefix}`;
    const command = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: fullPrefix,
    });

    const response = await s3Client.send(command);
    const keys = response.Contents?.map(item => {
      // 移除前缀，返回相对路径
      return item.Key?.replace(`${prefix}data/`, '') || '';
    }).filter(key => key.endsWith('.json')) || [];

    return keys;
  } catch (error) {
    console.error(`Error listing S3 JSON files:`, error);
    return [];
  }
}
