void splitList(list<T> &list1, list<T> &list2)
{
    // Add your code here
    if (mSize == 0)
        return;

    size_t s1 = (mSize + 1) / 2;
    size_t s2 = mSize - s1;

    node *first1 = mHeader->next;
    node *last1 = first1;
    for (int i = 0; i < s1 - 1; i++)
        last1 = last1->next;

    node *first2 = last1->next;
    node *last2 = mHeader->prev;

    first1->prev = list1.mHeader->prev;
    list1.mHeader->prev->next = first1;

    last1->next = list1.mHeader;
    list1.mHeader->prev = last1;
    list1.mSize = list1.mSize + s1;

    if (s2 != 0)
    {
        first2->prev = list2.mHeader->prev;
        list2.mHeader->prev->next = first2;

        last2->next = list2.mHeader;
        list2.mHeader->prev = last2;
        list2.mSize = list2.mSize + s2;
    }

    mSize = 0;
    mHeader->next = mHeader;
    mHeader->prev = mHeader;
}
