import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import * as fs from 'fs';

export interface R2Config {
  accessKey: string;
  secretKey: string;
  bucket: string;
  endpoint: string;
}

export class R2Service {
  private client: S3Client;
  private config: R2Config;

  constructor(config: R2Config) {
    this.config = config;
    let endpointUrl = config.endpoint;
    if (endpointUrl && !endpointUrl.startsWith('http://') && !endpointUrl.startsWith('https://')) {
      endpointUrl = `https://${endpointUrl}`;
    }
    
    this.client = new S3Client({
      region: 'auto',
      endpoint: endpointUrl,
      credentials: {
        accessKeyId: config.accessKey,
        secretAccessKey: config.secretKey,
      },
      forcePathStyle: true,
    });
  }

  async uploadFile(localPath: string, remoteKey: string): Promise<boolean> {
    try {
      const fileStream = fs.createReadStream(localPath);
      const upload = new Upload({
        client: this.client,
        params: {
          Bucket: this.config.bucket,
          Key: remoteKey,
          Body: fileStream,
        },
        queueSize: 4,
        partSize: 5 * 1024 * 1024,
      });
      await upload.done();
      return true;
    } catch (err) {
      console.error('R2 Upload error:', err);
      return false;
    }
  }

  async listObjects(prefix: string): Promise<{ key: string; lastModified: Date }[]> {
    const results: { key: string; lastModified: Date }[] = [];
    let continuationToken: string | undefined;
    try {
      do {
        const cmd = new ListObjectsV2Command({
          Bucket: this.config.bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        });
        const resp = await this.client.send(cmd);
        if (resp.Contents) {
          for (const obj of resp.Contents) {
            if (obj.Key && obj.LastModified) {
              results.push({ key: obj.Key, lastModified: obj.LastModified });
            }
          }
        }
        continuationToken = resp.NextContinuationToken;
      } while (continuationToken);
    } catch {
      // return partial results
    }
    return results;
  }

  async deleteObjects(keys: string[]): Promise<boolean> {
    if (keys.length === 0) return true;
    try {
      const chunks: string[][] = [];
      for (let i = 0; i < keys.length; i += 1000) {
        chunks.push(keys.slice(i, i + 1000));
      }
      for (const chunk of chunks) {
        const cmd = new DeleteObjectsCommand({
          Bucket: this.config.bucket,
          Delete: {
            Objects: chunk.map(k => ({ Key: k })),
            Quiet: true,
          },
        });
        await this.client.send(cmd);
      }
      return true;
    } catch {
      return false;
    }
  }
}
