#include <iostream>
#include <list>
#include <iterator>

using namespace std;

int main() {
    // เพิ่มความเร็วของ I/O สำหรับข้อมูลขนาด 1,000,000 ตัว
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k, v;
    if (!(cin >> n >> k >> v)) return 0;

    list<int> l;
    for (int i = 0; i < n; i++) {
        int x;
        cin >> x;
        l.push_back(x);
    }

    // 1. เดินหาตำแหน่ง K แล้วแทรกลูกปัดสี V ลงไป
    auto it = l.begin();
    for (int i = 0; i < k; i++) {
        ++it;
    }
    it = l.insert(it, v); // it จะชี้ที่ลูกปัดใหม่ที่เพิ่งยิงเข้าไป

    // 2. กำหนดขอบเขตลูกปัดสีเดียวกันรอบแรก
    auto left = it;
    auto right = it;
    int color = v;
    int count = 1;

    // ขยายไปทางซ้าย
    while (left != l.begin() && *prev(left) == color) {
        --left;
        count++;
    }
    // ขยายไปทางขวา
    while (next(right) != l.end() && *next(right) == color) {
        ++right;
        count++;
    }

    // 3. จำลองการระเบิดต่อเนื่อง (Chain Reaction)
    while (count >= 3) {
        // เช็คว่ามีลูกปัดทั้งสองฝั่งที่จะวิ่งมาชนกันหรือไม่
        bool can_collide = (left != l.begin() && next(right) != l.end());
        auto p_node = (left != l.begin()) ? prev(left) : l.end();
        auto n_node = (next(right) != l.end()) ? next(right) : l.end();

        // ระเบิดลูกปัดตั้งแต่ left จนถึง right ทิ้ง
        l.erase(left, next(right));

        // ตรวจสอบว่าสองฝั่งที่ไหลมาชนกันเป็นสีเดียวกันหรือไม่
        if (can_collide && *p_node == *n_node) {
            left = p_node;
            right = n_node;
            color = *left;
            count = 2; // เริ่มต้นที่ 2 ลูก (จากฝั่งซ้ายและขวาที่เพิ่งแตะกัน)

            // ขยายขอบเขตสีเดิมต่อออกไปทางซ้ายและขวา
            while (left != l.begin() && *prev(left) == color) {
                --left;
                count++;
            }
            while (next(right) != l.end() && *next(right) == color) {
                ++right;
                count++;
            }
        } else {
            // ชนกันแล้วคนละสี หรือไม่มีลูกปัดชนกันแล้ว ให้หยุดทันที
            break;
        }
    }

    // 4. แสดงผลลูกปัดที่เหลืออยู่
    for (auto it_ans = l.begin(); it_ans != l.end(); ++it_ans) {
        cout << *it_ans << (next(it_ans) == l.end() ? "" : " ");
    }
    cout << "\n";

    return 0;
}
