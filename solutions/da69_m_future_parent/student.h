template <typename KeyT, typename MappedT, typename CompareT>
typename CP::map_bst<KeyT, MappedT, CompareT>::iterator
CP::map_bst<KeyT, MappedT, CompareT>::future_parent(const KeyT &key)
{
  // 1. เรียก insert() โดยส่ง std::pair<KeyT, MappedT> เข้าไป
  // ค่า MappedT() จะสร้าง value เริ่มต้น (เช่น int จะได้ 0)
  auto result = insert(std::make_pair(key, MappedT()));

  // 2. ถ้า key มีอยู่แล้ว insert จะได้ result.second เป็น false
  if (!result.second)
  {
    return end(); // ตามเงื่อนไขโจทย์
  }

  // 3. ตรงนี้แหละคือจุดที่ติดปัญหาทาง Syntax! ⚠️
  // result.first คือ iterator ที่ชี้ไปยังโหนดที่เพิ่ง insert
  // แต่ในคลาส tree_iterator:
  // - มันมีแค่ operator* กับ -> ที่เข้าถึงเฉพาะ data (key, value)
  // - ตัวแปร ptr ถูกเก็บไว้ในส่วน protected ทำให้เราเขียน result.first.ptr->parent ไม่ได้!

  // 4. ถ้าจะลบทิ้งตามที่ตั้งใจไว้:
  erase(key);

  return ...; // ดึง parent ออกมาไม่ได้
}
