/** Map có giới hạn: vượt `max` thì bỏ mục dùng lâu nhất (giữ RAM ổn định khi dùng app lâu). */
export class LruMap<K, V> {
  private readonly map = new Map<K, V>()
  constructor(private readonly max: number) {}

  get size(): number {
    return this.map.size
  }

  has(key: K): boolean {
    return this.map.has(key)
  }

  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined
    const v = this.map.get(key) as V
    // Đưa lên cuối = mới dùng
    this.map.delete(key)
    this.map.set(key, v)
    return v
  }

  set(key: K, value: V): this {
    this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as K)
    return this
  }

  clear(): void {
    this.map.clear()
  }
}
