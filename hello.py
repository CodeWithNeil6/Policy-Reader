cart=[{'item1':'Apple','price':25,'quantity':2},
      {'item2':'Banana','price':15,'quantity':4},
      {'item3':'grapes','price':20,'quantity':6}]

def price(cart_items):
    total_price=0
    for item in cart_items:
     total_price+=item['price']*item['quantity']

    return total_price

print(price(cart))