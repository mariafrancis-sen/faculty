/* Demonstration material: array-based stack. */
#include <stdio.h>
#define MAX 5

int stack[MAX], top = -1;

void push(int x) { if (top < MAX - 1) stack[++top] = x; }
int pop(void) { return top >= 0 ? stack[top--] : -1; }

int main(void) {
    push(10); push(20);
    printf("%d\n", pop());
    return 0;
}
